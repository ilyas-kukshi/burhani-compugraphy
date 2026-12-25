import { describe, expect, it } from "vitest";
import type { FixAction, Stage } from "@bc/contracts";
import { checklistItems, nextAction } from "./stages.js";
import { makeApplicant } from "./testing.js";

// AC 5: each stage maps to the correct next action.
describe("nextAction", () => {
  const cases: Array<[Exclude<Stage, "needs_fix" | "preparing">, string, string]> = [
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
      needsFix: { reason: "x", action, fromStage: "preparing" },
    });
    expect(nextAction(applicant)).toEqual({ kind: action, label });
  });
});

// Spec 0001 rev. 4: a Preparing applicant's next action is its first unfinished checklist item.
describe("nextAction for Preparing", () => {
  const preparing = (checklist: NonNullable<Parameters<typeof makeApplicant>[0]>["checklist"]) =>
    makeApplicant({ stage: "preparing", checklist: checklist! });

  it("asks for missing details first", () => {
    expect(nextAction(preparing({ detailsMissing: 2, formGenerated: false, documents: { linked: false, checked: 0, total: 5 } }))).toEqual({ kind: "edit_details", label: "Edit details" });
  });

  it("then generating the form, for forms generated here", () => {
    expect(nextAction(preparing({ detailsMissing: 0, formGenerated: false, documents: { linked: false, checked: 0, total: 5 } }))).toEqual({ kind: "generate_form", label: "Generate form" });
  });

  it("skips the form for handwritten and agent forms, going to the documents", () => {
    expect(nextAction(preparing({ detailsMissing: 0, documents: { linked: false, checked: 0, total: 5 } }))).toEqual({ kind: "link_folder", label: "Link folder" });
  });

  it("then what's missing from a linked folder", () => {
    expect(nextAction(preparing({ detailsMissing: 0, formGenerated: true, documents: { linked: true, checked: 3, total: 5 } }))).toEqual({ kind: "check_documents", label: "See what's missing" });
  });
});

// Spec 0001 rev. 4 AC 15: the checklist shown on Preparing rows.
describe("checklistItems", () => {
  it("lists details, form and documents with status and action", () => {
    const items = checklistItems(makeApplicant({ stage: "preparing", checklist: { detailsMissing: 2, formGenerated: true, documents: { linked: true, checked: 3, total: 5 } } }));
    expect(items).toEqual([
      { item: "details", label: "Details", done: false, status: "2 missing", action: { kind: "edit_details", label: "Edit details" } },
      { item: "form", label: "Application form", done: true, status: "Generated", action: { kind: "generate_form", label: "Generate again" } },
      { item: "documents", label: "Documents", done: false, status: "3 of 5 checked", action: { kind: "check_documents", label: "See what's missing" } },
    ]);
  });

  it("leaves out the form for handwritten and agent forms", () => {
    const items = checklistItems(makeApplicant({ stage: "preparing", source: "handwritten_form", checklist: { detailsMissing: 0, documents: { linked: false, checked: 0, total: 5 } } }));
    expect(items.map((i) => i.item)).toEqual(["details", "documents"]);
    expect(items[0]).toEqual({ item: "details", label: "Details", done: true, status: "Complete", action: { kind: "edit_details", label: "Edit" } }); // spec 0009
    expect(items[1]).toMatchObject({ done: false, status: "No folder linked", action: { kind: "link_folder", label: "Link folder" } });
  });

  it("says 1 missing in the singular and marks complete documents done", () => {
    const items = checklistItems(makeApplicant({ stage: "preparing", checklist: { detailsMissing: 1, formGenerated: false, documents: { linked: true, checked: 5, total: 5 } } }));
    expect(items[0]!.status).toBe("1 missing");
    expect(items[1]).toMatchObject({ done: false, status: "Not generated", action: { kind: "generate_form", label: "Generate form" } });
    expect(items[2]).toMatchObject({ done: true, status: "5 of 5 checked" });
    expect(items[2]!.action).toEqual({ kind: "view_documents", label: "View documents" }); // spec 0021
  });

  it("is empty for applicants that aren't preparing", () => {
    expect(checklistItems(makeApplicant({ stage: "submitted" }))).toEqual([]);
  });
});
