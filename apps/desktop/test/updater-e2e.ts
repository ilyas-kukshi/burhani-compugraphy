/**
 * Spec 0007 AC 4-6 on a real Mac (the desktop workflow's Mac job): an installed copy of the app at an
 * older version updates itself from a local copy of this build's release, through the same code the
 * app uses (MacUpdater + apply.sh), and still opens. Then the failure cases.
 *
 *   node scripts/updater-e2e.mjs <release folder with the .zip files> <version>
 */
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleVersion, MacUpdater } from "../src/main/updates/macUpdater.js";

const [releaseDir, version] = process.argv.slice(2) as [string, string];
const arch = process.arch;
const fail = (m: string): never => {
  console.error(`UPDATER E2E FAILED: ${m}`);
  process.exit(1);
};
const sh = (cmd: string, args: string[]) => execFileSync(cmd, args, { encoding: "utf8" });

async function main() {
  // A local "latest release": the zips and latest-mac.json from this build.
  const server = createServer((req, res) => {
    const file = join(releaseDir, decodeURIComponent((req.url ?? "/").split("/").pop() ?? ""));
    // One connection per request: a kept-alive socket left idle during the slow steps (the smoke test)
    // is closed by the server and the next fetch fails on it ("fetch failed", seen in CI 12 Dec).
    if (!existsSync(file)) return void res.writeHead(404, { Connection: "close" }).end();
    res.writeHead(200, { Connection: "close" }).end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const feedUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/latest`;

  // "Installed" app: this build's app, marked as an older version and signed again (ad hoc).
  const applications = mkdtempSync(join(tmpdir(), "Applications-"));
  const appPath = join(applications, "Burhani Compugraphy.app");
  const built = join("release", arch === "arm64" ? "mac-arm64" : "mac", "Burhani Compugraphy.app");
  cpSync(built, appPath, { recursive: true, verbatimSymlinks: true });
  sh("/usr/bin/plutil", ["-replace", "CFBundleShortVersionString", "-string", "0.0.1", join(appPath, "Contents", "Info.plist")]);
  sh("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", appPath]);
  if ((await bundleVersion(appPath)) !== "0.0.1") fail("couldn't prepare the old app");

  const workDir = mkdtempSync(join(tmpdir(), "bc-updates-"));
  const unzip = async (zip: string, dir: string) => void sh("/usr/bin/ditto", ["-x", "-k", zip, dir]);
  const updater = new MacUpdater({ currentVersion: "0.0.1", arch, appPath, workDir, feedUrl, fetch: (u) => fetch(u), unzip });

  const state = await updater.check();
  if (state.status !== "ready" || state.version !== version) fail(`expected ready ${version}, got ${JSON.stringify(state)}`);
  console.log(`  downloaded and checked ${version}`);

  // The app quitting: a short-lived process stands in for it; apply.sh waits for it to exit.
  const app = spawn("sleep", ["1"]);
  await new Promise((r) => app.on("spawn", r));
  if (!(await updater.startApply(app.pid!, false))) fail("nothing to apply");
  const log = join(workDir, "update.log");
  for (let i = 0; i < 120 && !(existsSync(log) && /updated|not updating/.test(readFileSync(log, "utf8"))); i++) await new Promise((r) => setTimeout(r, 250));
  const text = existsSync(log) ? readFileSync(log, "utf8") : "";
  if (!text.includes("updated")) fail(`apply.sh: ${text}`);
  if ((await bundleVersion(appPath)) !== version) fail(`the app in place is ${await bundleVersion(appPath)}`);
  if (sh("/bin/ls", [applications]).trim() !== "Burhani Compugraphy.app") fail("left something behind");
  sh("/usr/bin/codesign", ["--verify", "--deep", appPath]);
  if (sh("/usr/bin/xattr", ["-l", appPath]).includes("com.apple.quarantine")) fail("still marked as downloaded");
  const smoke = sh(join(appPath, "Contents", "MacOS", "Burhani Compugraphy"), ["--smoke-test"]);
  if (!smoke.includes("SMOKE OK")) fail(`the updated app didn't open: ${smoke}`);
  console.log(`  swapped in and opened: ${version}`);

  // Can't replace itself: a folder this user can't change.
  const locked = mkdtempSync(join(tmpdir(), "Locked-"));
  const lockedApp = join(locked, "Burhani Compugraphy.app");
  mkdirSync(lockedApp);
  sh("/bin/chmod", ["555", locked]);
  const blocked = await new MacUpdater({ currentVersion: "0.0.1", arch, appPath: lockedApp, workDir: mkdtempSync(join(tmpdir(), "bc-u2-")), feedUrl, fetch: (u) => fetch(u), unzip }).check();
  sh("/bin/chmod", ["755", locked]);
  if (blocked.status !== "error" || !/can't be changed/.test(blocked.reason)) fail(`locked folder: ${JSON.stringify(blocked)}`);
  console.log("  a folder it can't change: nothing replaced, reason shown");

  server.close();
  console.log("UPDATER E2E OK");
}

main().catch((e: unknown) => fail(e instanceof Error ? e.stack ?? e.message : String(e)));
