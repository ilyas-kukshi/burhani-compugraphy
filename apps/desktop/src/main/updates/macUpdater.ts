import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { access, constants, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { UpdateState } from "@bc/contracts";
import { assetFor, newerVersion, parseMacManifest } from "@bc/core";
import { keepIfMatches } from "./checksum.js";
import { APPLY_SCRIPT } from "./applyScript.js";

export interface MacUpdaterDeps {
  currentVersion: string;
  arch: string;
  /** The running .app bundle. */
  appPath: string;
  /** Where downloads are kept (the app's data folder). */
  workDir: string;
  /** Folder URL of the latest release's files. */
  feedUrl: string;
  fetch: (url: string) => Promise<Response>;
  /** Unpacks a zip into a folder (ditto on Mac). */
  unzip: (zip: string, dir: string) => Promise<void>;
}

/**
 * The Mac app updating itself without Apple's updater (which needs a paid signature): read
 * latest-mac.json, download this processor's zip, check its sha512, unpack it, and on restart let
 * apply.sh swap it in (spec 0007).
 */
export class MacUpdater {
  state: UpdateState = { status: "idle" };
  private ready: { version: string; app: string } | undefined;
  private listeners = new Set<(s: UpdateState) => void>();

  constructor(private readonly deps: MacUpdaterDeps) {}

  onState(listener: (s: UpdateState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(state: UpdateState) {
    this.state = state;
    this.listeners.forEach((l) => l(state));
  }

  /** Why the app can't replace itself here, if it can't. */
  async cantReplace(): Promise<string | undefined> {
    const { appPath } = this.deps;
    if (!appPath.endsWith(".app")) return "Updates work in the installed app.";
    if (appPath.startsWith("/Volumes/")) return "Move the app to Applications first (it's running from the disk image).";
    if (appPath.includes("/AppTranslocation/")) return "Move the app to Applications and open it from there.";
    try {
      await access(dirname(appPath), constants.W_OK);
      return undefined;
    } catch {
      return `Couldn't replace the app in ${dirname(appPath)}: that folder can't be changed by this user.`;
    }
  }

  async check(): Promise<UpdateState> {
    if (this.state.status === "checking" || this.state.status === "downloading") return this.state;
    if (this.ready) return this.state;
    this.set({ status: "checking" });
    try {
      const res = await this.deps.fetch(`${this.deps.feedUrl}/latest-mac.json`);
      if (res.status === 404) return this.done({ status: "latest" });
      if (!res.ok) throw new Error(`the update server answered ${res.status}`);
      const manifest = parseMacManifest(await res.json());
      if (!manifest) throw new Error("the update file couldn't be read");
      const version = newerVersion(manifest, this.deps.currentVersion);
      if (!version) return this.done({ status: "latest" });
      const asset = assetFor(manifest, this.deps.arch);
      if (!asset) throw new Error(`no download for this Mac (${this.deps.arch})`);
      const blocked = await this.cantReplace();
      if (blocked) return this.done({ status: "error", reason: blocked });

      await mkdir(this.deps.workDir, { recursive: true });
      const zip = join(this.deps.workDir, asset.name);
      await this.download(`${this.deps.feedUrl}/${asset.name}`, zip, asset.size, version);
      if (!(await keepIfMatches(zip, asset.sha512))) throw new Error("the download was incomplete or changed (checksum didn't match); it will be fetched again");

      const unpacked = join(this.deps.workDir, version);
      await rm(unpacked, { recursive: true, force: true });
      await mkdir(unpacked, { recursive: true });
      await this.deps.unzip(zip, unpacked);
      await rm(zip, { force: true });
      const app = (await readdir(unpacked)).find((n) => n.endsWith(".app"));
      if (!app) throw new Error("the download had no app in it");
      const inside = await bundleVersion(join(unpacked, app));
      if (inside !== version) throw new Error(`the download is version ${inside ?? "unknown"}, expected ${version}`);
      this.ready = { version, app: join(unpacked, app) };
      return this.done({ status: "ready", version });
    } catch (e) {
      return this.done({ status: "error", reason: `Couldn't update: ${e instanceof Error ? e.message : String(e)}` });
    }
  }

  private done(state: UpdateState) {
    this.set(state);
    return state;
  }

  private async download(url: string, to: string, size: number, version: string) {
    const res = await this.deps.fetch(url);
    if (!res.ok || !res.body) throw new Error(`the download answered ${res.status}`);
    let got = 0;
    let shown = -1;
    const progress = new Transform({
      transform: (chunk: Buffer, _enc, cb) => {
        got += chunk.length;
        const percent = Math.min(100, Math.floor((got / size) * 100));
        if (percent !== shown) {
          shown = percent;
          this.set({ status: "downloading", version, percent });
        }
        cb(null, chunk);
      },
    });
    const part = `${to}.part`;
    await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), progress, createWriteStream(part));
    await rename(part, to);
  }

  /**
   * Starts apply.sh, which waits for this app to exit, swaps the new version in and (when `reopen`)
   * opens it. The caller quits the app right after. False when nothing is ready.
   */
  async startApply(pid: number, reopen: boolean): Promise<boolean> {
    if (!this.ready) return false;
    const script = join(this.deps.workDir, "apply.sh");
    await writeFile(script, APPLY_SCRIPT, { mode: 0o755 });
    const child = spawn("/bin/bash", [script, String(pid), this.deps.appPath, this.ready.app, join(this.deps.workDir, "update.log"), reopen ? "1" : "0"], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    this.ready = undefined;
    return true;
  }
}

/** CFBundleShortVersionString of an .app. */
export async function bundleVersion(app: string): Promise<string | undefined> {
  const plist = await readFile(join(app, "Contents", "Info.plist"), "utf8").catch(() => "");
  return /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
}
