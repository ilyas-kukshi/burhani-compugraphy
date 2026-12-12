import type { UpdateState } from "@bc/contracts";

/** The part of electron-updater's autoUpdater used here (so tests can pass a stand-in). */
export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on(event: string, listener: (...args: never[]) => void): unknown;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

/** Windows: the standard updater for NSIS installers, reading the releases repo (spec 0007). */
export class WinUpdater {
  state: UpdateState = { status: "idle" };
  private listeners = new Set<(s: UpdateState) => void>();
  private readyVersion: string | undefined;

  constructor(private readonly updater: AutoUpdaterLike) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = false;
    const on = (event: string, l: (...args: never[]) => void) => updater.on(event, l);
    on("checking-for-update", () => this.set({ status: "checking" }));
    on("update-not-available", () => this.set({ status: "latest" }));
    on("update-available", (info: { version: string }) => this.set({ status: "downloading", version: info.version }));
    on("download-progress", (p: { percent: number }) => {
      if (this.state.status === "downloading") this.set({ ...this.state, percent: Math.floor(p.percent) });
    });
    on("update-downloaded", (info: { version: string }) => {
      this.readyVersion = info.version;
      this.set({ status: "ready", version: info.version });
    });
    on("error", (e: Error) => this.set({ status: "error", reason: `Couldn't update: ${e?.message ?? "unknown problem"}` }));
  }

  onState(listener: (s: UpdateState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(state: UpdateState) {
    this.state = state;
    this.listeners.forEach((l) => l(state));
  }

  async check(): Promise<UpdateState> {
    if (this.readyVersion) return this.state;
    await this.updater.checkForUpdates().catch((e: unknown) => this.set({ status: "error", reason: `Couldn't update: ${e instanceof Error ? e.message : String(e)}` }));
    return this.state;
  }

  /** Restart to update: installs silently and opens the new version. */
  restart(): boolean {
    if (!this.readyVersion) return false;
    this.updater.quitAndInstall(true, true);
    return true;
  }

  /** Whether quitting now should install (not while a submission runs). */
  installOnQuit(allowed: boolean) {
    this.updater.autoInstallOnAppQuit = allowed && Boolean(this.readyVersion);
  }
}
