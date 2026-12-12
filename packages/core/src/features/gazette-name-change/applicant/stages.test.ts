import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { checklistFor, detailsEditable, formFingerprint, formNoLongerMatches, stageAfterEdit } from "./stages.js";
import { makeDetails } from "./testing.js";

const applicant = (overrides: Partial<Applicant> = {}): Applicant => {
  const details = overrides.details ?? makeDetails();
  return {
    id: "x",
    oldName: details.oldName,
    newName: details.newName,
    source: details.source,
    stage: "preparing",
    updatedAt: "2026-12-11T10:00:00.000Z",
    details,
    ...overrides,
  };
};

// AC 4: new applicants always start in Preparing; edit exceptions; missing fields listed.
describe("checklistFor", () => {
  it("counts missing details and adds the form item only for forms generated here", () => {
    const docs = { linked: false, checked: 0, total: 5 };
    expect(checklistFor(makeDetails({ reason: "", pincode: "" }), docs, false)).toEqual({ detailsMissing: 2, formGenerated: false, locationNeeded: true, documents: docs });
    expect(checklistFor(makeDetails({ source: "handwritten_form" }), docs, false)).toEqual({ detailsMissing: 0, locationNeeded: true, documents: docs });
  });

  it("notes a missing district, taluka or village (needed before submitting)", () => {
    const docs = { linked: false, checked: 0, total: 5 };
    const location = { district: { id: "1", name: "Thane" }, taluka: { id: "2", name: "Thane" }, village: { id: "3", name: "Airoli" } };
    expect(checklistFor(makeDetails({ source: "handwritten_form", location }), docs, false)).toEqual({ detailsMissing: 0, documents: docs });
  });
});

describe("stageAfterEdit", () => {
  it("keeps the stage for an ordinary edit", () => {
    expect(stageAfterEdit(applicant({ stage: "submitted" }), makeDetails())).toBe("submitted");
    expect(stageAfterEdit(applicant({ stage: "preparing" }), makeDetails({ reason: "" }))).toBe("preparing");
  });

  it("returns a Needs fix 'Edit details' applicant to where it came from once details pass", () => {
    const fix = applicant({ stage: "needs_fix", needsFix: { reason: "Address too long", action: "edit_details", fromStage: "ready_to_submit" } });
    expect(stageAfterEdit(fix, makeDetails())).toBe("ready_to_submit");
  });

  it("keeps it in Needs fix while the details still have errors or gaps", () => {
    const fix = applicant({ stage: "needs_fix", needsFix: { reason: "Address too long", action: "edit_details", fromStage: "ready_to_submit" } });
    expect(stageAfterEdit(fix, makeDetails({ address: "A".repeat(120) }))).toBe("needs_fix");
    expect(stageAfterEdit(fix, makeDetails({ reason: "" }))).toBe("needs_fix");
  });

  it("doesn't move a Needs fix applicant that is waiting for something other than details", () => {
    const fix = applicant({ stage: "needs_fix", needsFix: { reason: "Signature missing", action: "replace_scan", fromStage: "preparing" } });
    expect(stageAfterEdit(fix, makeDetails())).toBe("needs_fix");
  });

  it("sends a Ready to submit applicant back to Preparing when the edit leaves details incomplete", () => {
    expect(stageAfterEdit(applicant({ stage: "ready_to_submit" }), makeDetails({ pincode: "" }))).toBe("preparing");
  });
});

describe("formNoLongerMatches", () => {
  it("is false when the form was never generated", () => {
    expect(formNoLongerMatches(applicant(), makeDetails({ address: "ELSEWHERE" }))).toBe(false);
  });

  it("is true when a printed field changed after generating", () => {
    const generated = applicant({ formFingerprint: formFingerprint(makeDetails()) });
    expect(formNoLongerMatches(generated, makeDetails({ address: "ELSEWHERE" }))).toBe(true);
    expect(formNoLongerMatches(generated, makeDetails({ newName: { first: "RAVI", last: "VARMA" } }))).toBe(true);
  });

  it("is false when only fields that aren't printed changed", () => {
    const generated = applicant({ formFingerprint: formFingerprint(makeDetails()) });
    expect(formNoLongerMatches(generated, makeDetails({ minor: true, location: { district: { id: "517", name: "Thane" } } }))).toBe(false);
  });
});

// Spec 0009
describe("detailsEditable", () => {
  it("is true until the portal has the application", () => {
    expect(detailsEditable({ stage: "preparing" })).toBe(true);
    expect(detailsEditable({ stage: "ready_to_submit" })).toBe(true);
    expect(detailsEditable({ stage: "needs_fix" })).toBe(true);
    expect(detailsEditable({ stage: "needs_fix", applicationId: "2651" })).toBe(false);
    expect(detailsEditable({ stage: "needs_fix", portal: { applicationId: "2651" } })).toBe(false);
    expect(detailsEditable({ stage: "submitted", applicationId: "2651" })).toBe(false);
    expect(detailsEditable({ stage: "paid" })).toBe(false);
    expect(detailsEditable({ stage: "needs_fix", needsFix: { action: "check_portal" } })).toBe(false);
  });
});
