import { describe, expect, it } from "vitest";
import type { Applicant, DocumentReport } from "@bc/contracts";
import { makeDetails } from "../applicant/testing.js";
import { formFingerprint } from "../applicant/stages.js";
import { newApplicantRecord } from "../applicant/records.js";
import { FOLDER_MISSING, reconcileStage } from "./readiness.js";

const ctx = { by: { id: "u1", name: "Ilyas" }, now: "2026-12-12T00:00:00Z" };
const base = (): Applicant => {
  const r = newApplicantRecord("a1", makeDetails(), ctx);
  if (!r.ok) throw new Error("x");
  return { ...r.applicant, formFingerprint: formFingerprint(r.applicant.details) };
};
const good: DocumentReport = {
  folderFound: true,
  slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"],
  fileProblems: 0,
  signatures: { scan: "s", boxes: { old_name: "signed", new_name: "signed" } },
};
const withReport = (a: Applicant, report: DocumentReport): Applicant => ({ ...a, documents: { report, confirmations: [], signatureMarks: [] } });

// Spec 0004 AC 4
describe("stages from documents", () => {
  it("moves to Ready to submit when details, form and documents are all done", () => {
    expect(reconcileStage(withReport(base(), good))).toMatchObject({ stage: "ready_to_submit" });
    expect(reconcileStage(withReport(base(), good)).checklist).toBeUndefined();
  });

  it("stays in Preparing, with counts, while something isn't done", () => {
    const r = reconcileStage(withReport(base(), { ...good, fileProblems: 1 }));
    expect(r.stage).toBe("preparing");
    expect(r.checklist?.documents).toEqual({ linked: true, checked: expect.any(Number), total: expect.any(Number) });
    expect(r.checklist!.documents.checked).toBeLessThan(r.checklist!.documents.total);
  });

  it("needs the generated form for applicants whose form is made here", () => {
    const { formFingerprint: _f, ...noForm } = base();
    expect(reconcileStage(withReport(noForm as Applicant, good)).stage).toBe("preparing");
  });

  it("goes back to Preparing when a later change breaks a check", () => {
    const ready = reconcileStage(withReport(base(), good));
    expect(reconcileStage(withReport(ready, { ...good, slots: good.slots.filter((s) => s !== "photo") })).stage).toBe("preparing");
  });

  it("goes to Needs fix while the folder is missing, then back where it was", () => {
    const ready = reconcileStage(withReport(base(), good));
    const missing = reconcileStage(withReport(ready, { ...good, folderFound: false }));
    expect(missing).toMatchObject({ stage: "needs_fix", needsFix: { reason: FOLDER_MISSING, action: "relink_folder", fromStage: "ready_to_submit" } });
    expect(reconcileStage(withReport(missing, good)).stage).toBe("ready_to_submit");
  });

  it("leaves applicants without a report, or past Ready to submit, alone", () => {
    const a = base();
    expect(reconcileStage(a)).toBe(a);
    const submitted = withReport({ ...a, stage: "submitted" }, { ...good, fileProblems: 3 });
    expect(reconcileStage(submitted)).toBe(submitted);
  });
});

// Spec 0015: the signature check is optional for now.
describe("signatures don't hold an applicant back", () => {
  it("reaches Ready to submit with an unsigned, unclear or unchecked form", () => {
    const { signatures: _s, ...unchecked } = good;
    expect(reconcileStage(withReport(base(), unchecked)).stage).toBe("ready_to_submit");
    expect(reconcileStage(withReport(base(), { ...good, signatures: { scan: "s", boxes: { old_name: "empty", new_name: "unclear" } } })).stage).toBe("ready_to_submit");
  });
});
