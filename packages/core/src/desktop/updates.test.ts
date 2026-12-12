import { describe, expect, it } from "vitest";
import { assetFor, canRestartNow, compareVersions, newerVersion, parseMacManifest } from "./updates.js";

const sha = `${"A".repeat(86)}==`;
const manifest = {
  version: "0.1.42",
  releaseDate: "2026-12-12T10:00:00.000Z",
  files: [
    { arch: "arm64", name: "Burhani-Compugraphy-0.1.42-mac-arm64.zip", size: 1000, sha512: sha },
    { arch: "x64", name: "Burhani-Compugraphy-0.1.42-mac-x64.zip", size: 1001, sha512: sha },
  ],
};

// Spec 0007 AC 1.
describe("versions", () => {
  it("compares numerically, part by part", () => {
    expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
    expect(compareVersions("0.2.0", "0.1.99")).toBeGreaterThan(0);
    expect(compareVersions("v0.1.4", "0.1.4")).toBe(0);
    expect(compareVersions("junk", "0.0.1")).toBeLessThan(0);
  });

  it("offers only a newer version", () => {
    expect(newerVersion({ version: "0.1.42" }, "0.1.41")).toBe("0.1.42");
    expect(newerVersion({ version: "0.1.42" }, "0.1.42")).toBeUndefined();
    expect(newerVersion({ version: "0.1.40" }, "0.1.42")).toBeUndefined();
    expect(newerVersion({ version: "latest" }, "0.1.0")).toBeUndefined();
  });
});

describe("the Mac update file", () => {
  it("reads a well-formed file and picks this processor's download", () => {
    const parsed = parseMacManifest(manifest)!;
    expect(assetFor(parsed, "arm64")?.name).toBe("Burhani-Compugraphy-0.1.42-mac-arm64.zip");
    expect(assetFor(parsed, "x64")?.size).toBe(1001);
    expect(assetFor(parsed, "ia32")).toBeUndefined();
  });

  it("ignores anything malformed", () => {
    expect(parseMacManifest(null)).toBeUndefined();
    expect(parseMacManifest({ ...manifest, version: "next" })).toBeUndefined();
    expect(parseMacManifest({ ...manifest, files: [] })).toBeUndefined();
    expect(parseMacManifest({ ...manifest, files: [{ ...manifest.files[0], name: "../../evil.zip" }] })).toBeUndefined();
    expect(parseMacManifest({ ...manifest, files: [{ ...manifest.files[0], sha512: "abc" }] })).toBeUndefined();
  });
});

// Spec 0007 AC 3.
describe("restarting", () => {
  it("waits while a submission runs", () => {
    expect(canRestartNow(true)).toBe(false);
    expect(canRestartNow(false)).toBe(true);
  });
});
