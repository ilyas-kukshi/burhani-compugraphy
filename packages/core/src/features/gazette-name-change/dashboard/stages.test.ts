import { describe, expect, it } from "vitest";
import type { FixAction, Stage } from "@bc/contracts";
import { approve, InvalidTransitionError, nextAction, unapprove } from "./stages.js";
import { makeApplicant } from "./testing.js";

const NOW = "2026-12-11T12:00:00.000Z";

// AC 6: each stage maps to the correct next action.
describe("nextAction", () => {
  const cases: Array<[Exclude<Stage, "needs_fix">, string, string]> = [
    ["details_entered", "generate_form", "Generate form"],
    ["awaiting_documents", "link_folder", "Link folder"],
    ["ready_to_submit", "run_automation", "Select for run"],
    ["submitted", "review", "Review"],
    ["approved", "pay", "Pay"],
    ["paid", "view_receipt", "Receipt"],
  ];

  it.each(cases)("%s → %s (%s)", (stage, kind, label) => {
    expect(nextAction(makeApplicant({ stage }))).toEqual({ kind, label });
  });

  const fixCases: Array<[FixAction, string]> = [
    ["replace_scan", "Replace scan"],
    ["edit_details", "Edit details"],
    ["choose_village", "Choose village"],
    ["retry_automation", "Retry"],
    ["relink_folder", "Link folder again"],
    ["review", "Review"],
  ];

  it.each(fixCases)("needs_fix with %s → %s", (action, label) => {
    const applicant = makeApplicant({
      stage: "needs_fix",
      needsFix: { reason: "x", action, fromStage: "awaiting_documents" },
    });
    expect(nextAction(applicant)).toEqual({ kind: action, label });
  });
});

// AC 7: approve moves submitted → approved; unapprove moves it back; nothing else is approvable.
describe("approve / unapprove", () => {
  it("approves a submitted applicant and stamps the time", () => {
    const result = approve(makeApplicant({ stage: "submitted" }), NOW);
    expect(result.stage).toBe("approved");
    expect(result.updatedAt).toBe(NOW);
  });

  it("does not modify the original applicant", () => {
    const original = makeApplicant({ stage: "submitted" });
    approve(original, NOW);
    expect(original.stage).toBe("submitted");
  });

  it("unapproves an approved applicant back to submitted", () => {
    expect(unapprove(makeApplicant({ stage: "approved" }), NOW).stage).toBe("submitted");
  });

  const notApprovable: Stage[] = ["details_entered", "awaiting_documents", "ready_to_submit", "approved", "paid", "needs_fix"];
  it.each(notApprovable)("refuses to approve from %s", (stage) => {
    expect(() => approve(makeApplicant({ stage }), NOW)).toThrow(InvalidTransitionError);
  });

  const notUnapprovable: Stage[] = ["details_entered", "awaiting_documents", "ready_to_submit", "submitted", "paid", "needs_fix"];
  it.each(notUnapprovable)("refuses to unapprove from %s", (stage) => {
    expect(() => unapprove(makeApplicant({ stage }), NOW)).toThrow(InvalidTransitionError);
  });
});
