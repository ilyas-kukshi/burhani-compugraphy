/**
 * The desktop app updating itself (spec 0007), as its screens see it. Stays on the computer.
 */
export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "latest" }
  | { status: "downloading"; version: string; percent?: number }
  /** Downloaded and checked; applied on Restart to update (or the next close and open). */
  | { status: "ready"; version: string }
  | { status: "error"; reason: string };

/** latest-mac.json, published with each release: the Mac app updates itself from it. */
export interface MacUpdateManifest {
  version: string;
  /** ISO 8601. */
  releaseDate: string;
  files: Array<{ arch: "arm64" | "x64"; name: string; size: number; sha512: string }>;
}
