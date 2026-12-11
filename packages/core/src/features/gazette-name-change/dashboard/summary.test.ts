import { describe, expect, it } from "vitest";
import { countByStage, inBatch, openingStage } from "./summary.js";
import { makeApplicant } from "./testing.js";

const fix = (reason: string, updatedAt: string) =>
  makeApplicant({
    stage: "needs_fix",
    needsFix: { reason, action: "replace_scan", fromStage: "awaiting_documents" },
    updatedAt,
  });

// AC 1: stage counts equal the number of applicants in each stage, for the selected batch or all.
describe("countByStage", () => {
  it("counts every stage, including zeros", () => {
    const counts = countByStage([
      makeApplicant({ stage: "submitted" }),
      makeApplicant({ stage: "submitted" }),
      makeApplicant({ stage: "paid" }),
      fix("x", "2026-12-11T10:00:00.000Z"),
    ]);
    expect(counts).toEqual({
      all: 4,
      details_entered: 0,
      awaiting_documents: 0,
      ready_to_submit: 0,
      submitted: 2,
      paid: 1,
      needs_fix: 1,
    });
  });

  it("is all zeros for no applicants", () => {
    expect(Object.values(countByStage([])).every((n) => n === 0)).toBe(true);
  });

  it("counts only the selected batch when scoped with inBatch", () => {
    const list = [
      makeApplicant({ stage: "paid", batchId: "b1" }),
      makeApplicant({ stage: "paid", batchId: "b2" }),
      makeApplicant({ stage: "details_entered" }),
    ];
    expect(countByStage(inBatch(list, "b1")).paid).toBe(1);
    expect(inBatch(list, "all")).toHaveLength(3);
  });
});

// AC 2: open on Needs fix when it has applicants, otherwise the first stage that has any, otherwise Details entered.
describe("openingStage", () => {
  it("opens on Needs fix when something needs fixing", () => {
    expect(openingStage(countByStage([makeApplicant({ stage: "submitted" }), fix("x", "2026-12-11T10:00:00.000Z")]))).toBe("needs_fix");
  });

  it("otherwise opens on the first stage in order that has applicants", () => {
    expect(openingStage(countByStage([makeApplicant({ stage: "paid" }), makeApplicant({ stage: "ready_to_submit" })]))).toBe("ready_to_submit");
  });

  it("opens on Details entered when there are no applicants", () => {
    expect(openingStage(countByStage([]))).toBe("details_entered");
  });
});
