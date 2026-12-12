import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APPLY_SCRIPT } from "./applyScript.js";
import { keepIfMatches } from "./checksum.js";
import { bundleVersion, MacUpdater } from "./macUpdater.js";
import { WinUpdater, type AutoUpdaterLike } from "./winUpdater.js";

const plist = (v: string) => `<?xml version="1.0"?><plist><dict><key>CFBundleShortVersionString</key><string>${v}</string></dict></plist>`;

function fakeApp(dir: string, version: string, marker = version) {
  const app = join(dir, "Burhani Compugraphy.app");
  mkdirSync(join(app, "Contents"), { recursive: true });
  writeFileSync(join(app, "Contents", "Info.plist"), plist(version));
  writeFileSync(join(app, "Contents", "marker"), marker);
  return app;
}

/** A release folder served from memory; the "zip" is a JSON listing that the fake unzip turns into an app. */
function release(version: string, opts: { tamper?: boolean; wrongInside?: string } = {}) {
  const zip = Buffer.from(JSON.stringify({ version: opts.wrongInside ?? version }));
  const sha512 = createHash("sha512").update(zip).digest("base64");
  const name = `Burhani-Compugraphy-${version}-mac-arm64.zip`;
  const manifest = { version, releaseDate: "2026-12-12T00:00:00.000Z", files: [{ arch: "arm64", name, size: zip.length, sha512 }] };
  const served: Record<string, Buffer> = {
    "latest-mac.json": Buffer.from(JSON.stringify(manifest)),
    [name]: opts.tamper ? Buffer.concat([zip, Buffer.from("x")]) : zip,
  };
  const requested: string[] = [];
  const fetch = async (url: string) => {
    const file = url.split("/").pop()!;
    requested.push(file);
    const body = served[file];
    return body ? new Response(body) : new Response("not found", { status: 404 });
  };
  const unzip = async (zipPath: string, dir: string) => {
    const { version: v } = JSON.parse(readFileSync(zipPath, "utf8")) as { version: string };
    fakeApp(dir, v);
  };
  return { fetch, unzip, requested, name };
}

function updater(appPath: string, r: ReturnType<typeof release>, current = "0.1.41") {
  return new MacUpdater({ currentVersion: current, arch: "arm64", appPath, workDir: mkdtempSync(join(tmpdir(), "bc-upd-")), feedUrl: "https://example.test/latest", fetch: r.fetch, unzip: r.unzip });
}

// Spec 0007 AC 2, 4-6.
describe("Mac updater", () => {
  it("finds a newer version, downloads this processor's file, checks it and gets it ready", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const r = release("0.1.42");
    const u = updater(fakeApp(apps, "0.1.41"), r);
    const states: string[] = [];
    u.onState((s) => states.push(s.status));
    expect(await u.check()).toEqual({ status: "ready", version: "0.1.42" });
    expect(r.requested).toEqual(["latest-mac.json", r.name]);
    expect(states).toContain("downloading");
  });

  it("says it's the latest when nothing newer is published", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    expect(await updater(fakeApp(apps, "0.1.42"), release("0.1.42"), "0.1.42").check()).toEqual({ status: "latest" });
  });

  it("refuses a download whose checksum doesn't match, and deletes it", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const r = release("0.1.42", { tamper: true });
    const u = updater(fakeApp(apps, "0.1.41"), r);
    const state = await u.check();
    expect(state).toMatchObject({ status: "error", reason: expect.stringContaining("checksum didn't match") });
    expect(await u.startApply(process.pid, false)).toBe(false);
  });

  it("refuses an app inside the download that isn't the announced version", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const u = updater(fakeApp(apps, "0.1.41"), release("0.1.42", { wrongInside: "0.1.40" }));
    expect(await u.check()).toMatchObject({ status: "error", reason: expect.stringContaining("expected 0.1.42") });
  });

  it("won't try when it can't replace itself (running from the disk image)", async () => {
    const u = updater("/Volumes/Burhani Compugraphy/Burhani Compugraphy.app", release("0.1.42"));
    expect(await u.check()).toMatchObject({ status: "error", reason: expect.stringContaining("Move the app to Applications") });
  });

  it("deletes a mismatched file (checksum helper)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bc-sum-"));
    const file = join(dir, "x.zip");
    writeFileSync(file, "abc");
    expect(await keepIfMatches(file, "nope")).toBe(false);
    expect(existsSync(file)).toBe(false);
  });

  it("reads an app's version", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    expect(await bundleVersion(fakeApp(apps, "1.2.3"))).toBe("1.2.3");
  });
});

/** Runs apply.sh against a process that exits after a moment, like the app quitting. */
async function runApply(current: string, next: string) {
  const dir = mkdtempSync(join(tmpdir(), "bc-apply-"));
  const script = join(dir, "apply.sh");
  writeFileSync(script, APPLY_SCRIPT);
  chmodSync(script, 0o755);
  const app = spawn("sleep", ["0.5"]);
  const log = join(dir, "update.log");
  // Async, so this test process reaps the "app" when it exits (as launchd does for the real app).
  const status = await new Promise<number | null>((resolve) => spawn("/bin/bash", [script, String(app.pid), current, next, log, "0"]).on("exit", resolve));
  return { status, log: readFileSync(log, "utf8") };
}

const isWindows = process.platform === "win32";

describe.skipIf(isWindows)("apply.sh (swapping the app in on restart)", { timeout: 20_000 }, () => {
  it("waits for the app to exit, swaps the new version in and removes the old one", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const current = fakeApp(apps, "0.1.41");
    const next = fakeApp(mkdtempSync(join(tmpdir(), "bc-new-")), "0.1.42");
    const { status, log } = await runApply(current, next);
    expect(status).toBe(0);
    expect(log).toContain("updated");
    expect(await bundleVersion(current)).toBe("0.1.42");
    expect(existsSync(next)).toBe(false);
    expect(spawnSync("ls", [apps]).stdout.toString().trim()).toBe("Burhani Compugraphy.app");
  });

  it("leaves the old app in place when the new one is missing", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const current = fakeApp(apps, "0.1.41");
    const { status, log } = await runApply(current, join(apps, "missing.app"));
    expect(status).toBe(1);
    expect(log).toContain("not updating");
    expect(await bundleVersion(current)).toBe("0.1.41");
  });

  it("puts the old app back if the new one can't be moved in", async () => {
    const apps = mkdtempSync(join(tmpdir(), "bc-apps-"));
    const current = fakeApp(apps, "0.1.41");
    // A "new app" that is a file where a folder is expected inside a read-only place can't be moved.
    const locked = mkdtempSync(join(tmpdir(), "bc-locked-"));
    const next = fakeApp(locked, "0.1.42");
    cpSync(next, `${next}-copy`, { recursive: true });
    chmodSync(locked, 0o555);
    const { status } = await runApply(current, next);
    chmodSync(locked, 0o755);
    if (process.getuid?.() === 0) return; // root can move anything; the rule is covered on CI's user
    expect(status).toBe(1);
    expect(await bundleVersion(current)).toBe("0.1.41");
  });
});

// Spec 0007 AC 3, 7.
describe("Windows updater", () => {
  function fake() {
    const handlers = new Map<string, (...a: never[]) => void>();
    const calls: string[] = [];
    const u: AutoUpdaterLike = {
      autoDownload: false,
      autoInstallOnAppQuit: true,
      on: (e, l) => handlers.set(e, l),
      checkForUpdates: async () => {
        calls.push("check");
        return undefined;
      },
      quitAndInstall: (silent, run) => void calls.push(`install silent=${silent} run=${run}`),
    };
    const emit = (e: string, ...a: unknown[]) => (handlers.get(e) as ((...x: unknown[]) => void) | undefined)?.(...a);
    return { u, calls, emit };
  }

  it("downloads in the background and installs only on Restart (or quitting, when allowed)", async () => {
    const { u, calls, emit } = fake();
    const w = new WinUpdater(u);
    expect(u.autoDownload).toBe(true);
    expect(u.autoInstallOnAppQuit).toBe(false);
    expect(w.restart()).toBe(false);
    await w.check();
    emit("update-available", { version: "0.1.42" });
    emit("download-progress", { percent: 40.5 });
    expect(w.state).toEqual({ status: "downloading", version: "0.1.42", percent: 40 });
    emit("update-downloaded", { version: "0.1.42" });
    expect(w.state).toEqual({ status: "ready", version: "0.1.42" });
    w.installOnQuit(false);
    expect(u.autoInstallOnAppQuit).toBe(false);
    w.installOnQuit(true);
    expect(u.autoInstallOnAppQuit).toBe(true);
    expect(w.restart()).toBe(true);
    expect(calls).toEqual(["check", "install silent=true run=true"]);
  });
});
