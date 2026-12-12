import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { app, net } from "electron";
import type { UpdateState } from "@bc/contracts";
import { canRestartNow } from "@bc/core";
import { MacUpdater } from "./macUpdater.js";
import { WinUpdater, type AutoUpdaterLike } from "./winUpdater.js";

/** Where releases are published (spec 0007): the public releases repo's latest release. */
export const RELEASES = { owner: "ilyas-kukshi", repo: "burhani-compugraphy-releases" };
const FEED = `https://github.com/${RELEASES.owner}/${RELEASES.repo}/releases/latest/download`;
const EVERY = 2 * 60 * 60 * 1000;

/**
 * The app keeping itself up to date (spec 0007): checks when it opens and every 2 hours, downloads in
 * the background, applies on Restart to update or the next close and open, never while a submission runs.
 */
export class Updates {
  private impl: MacUpdater | WinUpdater | undefined;
  private listeners = new Set<(s: UpdateState) => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Restart to update was clicked while a submission ran: restart when it finishes. */
  private restartWhenFree = false;
  private unsupported: UpdateState | undefined;

  constructor(private readonly submissionRunning: () => boolean) {
    if (!app.isPackaged) {
      this.unsupported = { status: "error", reason: "Updates work in the installed app." };
      return;
    }
    if (process.platform === "darwin") {
      // …/Burhani Compugraphy.app/Contents/MacOS/Burhani Compugraphy → the .app
      const appPath = join(app.getPath("exe"), "..", "..", "..");
      this.impl = new MacUpdater({
        currentVersion: app.getVersion(),
        arch: process.arch,
        appPath,
        workDir: join(app.getPath("userData"), "updates"),
        feedUrl: FEED,
        fetch: (url) => net.fetch(url),
        unzip: async (zip, dir) => void (await promisify(execFile)("/usr/bin/ditto", ["-x", "-k", zip, dir])),
      });
    } else if (process.platform === "win32") {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { autoUpdater } = require("electron-updater") as { autoUpdater: AutoUpdaterLike };
      this.impl = new WinUpdater(autoUpdater);
    } else {
      this.unsupported = { status: "error", reason: "Updates are for the Mac and Windows apps." };
    }
    this.impl?.onState((s) => this.listeners.forEach((l) => l(s)));
  }

  get version() {
    return app.getVersion();
  }

  get state(): UpdateState {
    return this.unsupported ?? this.impl?.state ?? { status: "idle" };
  }

  onState(listener: (s: UpdateState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start() {
    if (!this.impl) return;
    setTimeout(() => void this.check(), 15_000);
    this.timer ??= setInterval(() => void this.check(), EVERY);
  }

  async check(): Promise<UpdateState> {
    if (!this.impl) return this.state;
    return this.impl.check();
  }

  /** Restart to update. Waits for a running submission; returns "waiting" in that case. */
  async restart(): Promise<"restarting" | "waiting" | "nothing"> {
    if (this.state.status !== "ready") return "nothing";
    if (!canRestartNow(this.submissionRunning())) {
      this.restartWhenFree = true;
      return "waiting";
    }
    return (await this.applyNow(true)) ? "restarting" : "nothing";
  }

  /** Called when a submission finishes. */
  submissionFinished() {
    if (this.restartWhenFree) {
      this.restartWhenFree = false;
      void this.applyNow(true);
    }
  }

  get waitingToRestart() {
    return this.restartWhenFree;
  }

  private async applyNow(reopen: boolean): Promise<boolean> {
    if (this.impl instanceof WinUpdater) return this.impl.restart();
    if (this.impl instanceof MacUpdater && (await this.impl.startApply(process.pid, reopen))) {
      app.quit();
      return true;
    }
    return false;
  }

  /** On quit: a ready update goes in place (not opened), unless a submission is running. */
  async beforeQuit(): Promise<void> {
    const allowed = canRestartNow(this.submissionRunning()) && this.state.status === "ready";
    if (this.impl instanceof WinUpdater) this.impl.installOnQuit(allowed);
    else if (this.impl instanceof MacUpdater && allowed) await this.impl.startApply(process.pid, false);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }
}
