import { describe, expect, it } from "vitest";
import { countByStage, inBatch, needsAttention, readyToPay, GAZETTE_NAME_CHANGE_FEE_INR } from "./summary.js";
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
      details_entered: 0,
      awaiting_documents: 0,
      ready_to_submit: 0,
      submitted: 2,
      approved: 0,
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

// AC 2: Needs attention lists exactly the applicants in Needs fix, each with its reason and action.
describe("needsAttention", () => {
  it("lists only needs_fix applicants with reason and action, longest-waiting first", () => {
    const newer = fix("Signature missing", "2026-12-11T11:00:00.000Z");
    const older = fix("Address too long", "2026-12-10T09:00:00.000Z");
    const items = needsAttention([makeApplicant({ stage: "submitted" }), newer, older]);
    expect(items.map((i) => i.applicant.id)).toEqual([older.id, newer.id]);
    expect(items[0]).toMatchObject({ reason: "Address too long", action: { kind: "replace_scan", label: "Replace scan" } });
  });

  it("is empty when nothing needs fixing", () => {
    expect(needsAttention([makeApplicant({ stage: "paid" })])).toEqual([]);
  });
});

// AC 3: Ready to pay count and total cover exactly the Approved applicants (₹500 each) in scope.
describe("readyToPay", () => {
  it("counts approved applicants at ₹500 each", () => {
    expect(GAZETTE_NAME_CHANGE_FEE_INR).toBe(500);
    const result = readyToPay([
      makeApplicant({ stage: "approved" }),
      makeApplicant({ stage: "approved" }),
      makeApplicant({ stage: "submitted" }),
      makeApplicant({ stage: "paid" }),
    ]);
    expect(result).toEqual({ count: 2, totalInr: 1000 });
  });

  it("is zero when nothing is approved", () => {
    expect(readyToPay([])).toEqual({ count: 0, totalInr: 0 });
  });
});
