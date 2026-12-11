import { describe, expect, it } from "vitest";
import type { FixAction, Stage } from "@bc/contracts";
import { nextAction } from "./stages.js";
import { makeApplicant } from "./testing.js";

// AC 5: each stage maps to the correct next action.
describe("nextAction", () => {
  const cases: Array<[Exclude<Stage, "needs_fix">, string, string]> = [
    ["details_entered", "generate_form", "Generate form"],
    ["awaiting_documents", "link_folder", "Link folder"],
    ["ready_to_submit", "submit_to_portal", "Submit to portal"],
    ["submitted", "pay", "Pay"],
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
