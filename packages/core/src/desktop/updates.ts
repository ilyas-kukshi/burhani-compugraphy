import type { MacUpdateManifest } from "@bc/contracts";

/** Spec 0007: which version is newer, what to download, and when a restart may happen. */

const parts = (v: string) => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
};

export const isVersion = (v: unknown): v is string => typeof v === "string" && parts(v) !== undefined;

/** Negative if a < b, 0 if equal, positive if a > b. Unreadable versions count as oldest. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a) ?? [-1, -1, -1];
  const y = parts(b) ?? [-1, -1, -1];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return 0;
}

/** The manifest's version when it's newer than the running one. */
export function newerVersion(manifest: { version: string }, current: string): string | undefined {
  return isVersion(manifest.version) && compareVersions(manifest.version, current) > 0 ? manifest.version.replace(/^v/, "") : undefined;
}

/** Strict reading of latest-mac.json; undefined when anything is off (then no update is offered). */
export function parseMacManifest(raw: unknown): MacUpdateManifest | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const m = raw as Record<string, unknown>;
  if (!isVersion(m.version) || typeof m.releaseDate !== "string" || !Array.isArray(m.files) || m.files.length === 0) return undefined;
  const files: MacUpdateManifest["files"] = [];
  for (const f of m.files as Array<Record<string, unknown>>) {
    if (!f || (f.arch !== "arm64" && f.arch !== "x64")) return undefined;
    if (typeof f.name !== "string" || !/^[\w.-]+\.zip$/.test(f.name)) return undefined;
    if (typeof f.size !== "number" || !(f.size > 0)) return undefined;
    if (typeof f.sha512 !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(f.sha512)) return undefined;
    files.push({ arch: f.arch, name: f.name, size: f.size, sha512: f.sha512 });
  }
  return { version: m.version, releaseDate: m.releaseDate, files };
}

export function assetFor(manifest: MacUpdateManifest, arch: string) {
  return manifest.files.find((f) => f.arch === arch);
}

/** Restart to update waits while a submission is running (spec 0007). */
export const canRestartNow = (submissionRunning: boolean) => !submissionRunning;
