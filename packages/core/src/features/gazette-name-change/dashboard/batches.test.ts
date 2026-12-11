import { describe, expect, it } from "vitest";
import { batchName } from "./batches.js";

// AC 8: first run on a date is "Batch <d Mon>"; later runs that day append " (2)", " (3)".
describe("batchName", () => {
  const dec11 = new Date(2026, 11, 11, 15, 30);

  it("names the first run of a day by its date", () => {
    expect(batchName(dec11, [])).toBe("Batch 11 Dec");
  });

  it("numbers later runs on the same day", () => {
    expect(batchName(dec11, ["Batch 11 Dec"])).toBe("Batch 11 Dec (2)");
    expect(batchName(dec11, ["Batch 11 Dec", "Batch 11 Dec (2)"])).toBe("Batch 11 Dec (3)");
  });

  it("ignores batches from other days", () => {
    expect(batchName(dec11, ["Batch 4 Dec", "Batch 4 Dec (2)"])).toBe("Batch 11 Dec");
  });

  it("uses single-digit days without padding", () => {
    expect(batchName(new Date(2026, 0, 4), [])).toBe("Batch 4 Jan");
  });

  it("fills the next number after the highest used, even with gaps", () => {
    expect(batchName(dec11, ["Batch 11 Dec", "Batch 11 Dec (3)"])).toBe("Batch 11 Dec (4)");
  });
});
