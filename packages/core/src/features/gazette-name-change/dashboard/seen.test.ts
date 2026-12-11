import { describe, expect, it } from "vitest";
import { needsFixIds, shouldExpandNeedsAttention } from "./seen.js";
import { makeApplicant } from "./testing.js";

const fix = (id: string) =>
  makeApplicant({ id, stage: "needs_fix", needsFix: { reason: "x", action: "edit_details", fromStage: "awaiting_documents" } });

// AC 3: Needs attention opens automatically only for Needs fix applicants not seen before;
// once shown, those applicants count as seen.
describe("shouldExpandNeedsAttention", () => {
  it("expands when a needs-fix applicant hasn't been seen", () => {
    expect(shouldExpandNeedsAttention([fix("a"), fix("b")], new Set(["a"]))).toBe(true);
  });

  it("stays collapsed when every needs-fix applicant has been seen", () => {
    expect(shouldExpandNeedsAttention([fix("a"), makeApplicant({ stage: "paid" })], new Set(["a"]))).toBe(false);
  });

  it("stays collapsed when nothing needs fixing", () => {
    expect(shouldExpandNeedsAttention([makeApplicant({ stage: "submitted" })], new Set())).toBe(false);
  });

  it("expands for the first visit when there are fixes", () => {
    expect(shouldExpandNeedsAttention([fix("a")], new Set())).toBe(true);
  });
});

describe("needsFixIds", () => {
  it("is the set to remember as seen: exactly the current needs-fix applicants", () => {
    expect([...needsFixIds([fix("a"), makeApplicant({ id: "z", stage: "paid" }), fix("b")])].sort()).toEqual(["a", "b"]);
  });

  it("forgets applicants that left needs fix, so returning to it counts as new", () => {
    const seen = needsFixIds([fix("b")]); // "a" was fixed and is no longer remembered
    expect(shouldExpandNeedsAttention([fix("a"), fix("b")], seen)).toBe(true);
  });
});
