import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { savedReceipt } from "./receipts.js";

// Spec 0025.
const folder = mkdtempSync(join(tmpdir(), "bc-receipts-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("finding a saved receipt", () => {
  it("never gives another application's", () => {
    const old = join(folder, "receipt-111.pdf");
    writeFileSync(old, "x");
    expect(savedReceipt("111", old, [])).toBe(old);
    expect(savedReceipt("222", old, [folder])).toBeUndefined();
    expect(savedReceipt("111", undefined, [undefined, folder])).toBe(old);
    expect(savedReceipt("111", join(folder, "gone", "receipt-111.pdf"), [folder])).toBe(old);
  });
});
