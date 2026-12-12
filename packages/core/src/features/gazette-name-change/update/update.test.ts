import { describe, expect, it } from "vitest";
import type { Applicant, DocumentReport } from "@bc/contracts";
import { editedApplicantRecord, newApplicantRecord, summaryOf } from "../applicant/records.js";
import { detailsEditable } from "../applicant/stages.js";
import { makeDetails } from "../applicant/testing.js";
import { evaluateDocuments } from "../documents/checks.js";
import { reportFromView, reportProblem } from "../documents/report.js";
import { paidRecord } from "../payments/records.js";
import { applySubmissionEvent } from "../submission/records.js";
import { changeCancelledRecord, changeRequestedRecord } from "./records.js";

// Spec 0010: change a submitted application and update it on the portal.
const ilyas = { id: "u1", name: "Ilyas" };
const ctx = { by: ilyas, now: "2026-12-12T16:00:00.000Z" };
const FULL = ["address_proof:aadhaar", "application_form", "legal:affidavit", "photo", "photo_proof:aadhaar"] as const;
const report = (over: Partial<DocumentReport> = {}): DocumentReport => ({
  folderFound: true,
  slots: [...FULL],
  fileProblems: 0,
  signatures: { scan: "0123456789abcdef0123456789abcdef", boxes: { old_name: "signed", new_name: "signed" } },
  ...over,
});

function submitted(over: Partial<Applicant> = {}): Applicant {
  const r = newApplicantRecord("a1", makeDetails({ source: "handwritten_form", location: { district: { id: "519", name: "Mumbai City" }, taluka: { id: "9004", name: "Mumbai City" }, village: { id: "900004", name: "Mumbai City" } } }), ctx);
  if (!r.ok) throw new Error("bad details");
  return {
    ...r.applicant,
    stage: "submitted",
    batchId: "b1",
    applicationId: "2651990042239600379016",
    portal: { applicationId: "2651990042239600379016", districtId: "519", serviceId: "2239", createdAt: ctx.now, createdBy: ilyas, submittedAt: ctx.now, submittedBy: ilyas },
    documents: { report: report(), reportedAt: ctx.now, confirmations: [], signatureMarks: [] },
    ...over,
  } as Applicant;
}

describe("Change on a submitted application", () => {
  it("goes back to Ready to submit, marked for an update, keeping its ID and batch", () => {
    const r = changeRequestedRecord(submitted(), ctx);
    if (!r.ok) throw new Error(r.message);
    expect(r.applicant).toMatchObject({ stage: "ready_to_submit", batchId: "b1", applicationId: "2651990042239600379016", portalUpdate: { requestedAt: ctx.now, requestedBy: ilyas, edited: false } });
    expect(r.applicant.version).toBe(2);
    expect(summaryOf(r.applicant)).toMatchObject({ updateOnPortal: { edited: false } });
    expect(summaryOf(r.applicant)).not.toHaveProperty("portalUpdate");
  });

  it("goes to Preparing when its documents aren't ready", () => {
    const r = changeRequestedRecord(submitted({ documents: { report: report({ slots: ["photo"] }), reportedAt: ctx.now, confirmations: [], signatureMarks: [] } }), ctx);
    expect(r.ok && r.applicant.stage).toBe("preparing");
  });

  it("is refused once paid, and for applications not on the portal", () => {
    const paid = submitted({ stage: "paid", payment: { paidOn: "12/12/2026", recordedAt: ctx.now, recordedBy: ilyas } });
    expect(changeRequestedRecord(paid, ctx)).toEqual({ ok: false, message: "This application is paid; it can't be changed." });
    const { portal: _p, applicationId: _a, ...notOnPortal } = submitted();
    expect(changeRequestedRecord({ ...notOnPortal, stage: "ready_to_submit" } as Applicant, ctx).ok).toBe(false);
  });

  it("makes the details editable until the update is done", () => {
    const changed = changeRequestedRecord(submitted(), ctx);
    if (!changed.ok) throw new Error();
    expect(detailsEditable(changed.applicant)).toBe(true);
    expect(detailsEditable(summaryOf(changed.applicant))).toBe(true);
    const edited = editedApplicantRecord(changed.applicant, { ...changed.applicant.details, address: "5 MARINE DRIVE, MUMBAI" }, ctx);
    if (!edited.ok) throw new Error();
    expect(edited.applicant.portalUpdate).toMatchObject({ edited: true });
    expect(edited.applicant.applicationId).toBe("2651990042239600379016");
  });

  it("can be cancelled back to Submitted only while nothing was edited", () => {
    const changed = changeRequestedRecord(submitted(), ctx);
    if (!changed.ok) throw new Error();
    const back = changeCancelledRecord(changed.applicant, ctx);
    expect(back.ok && back.applicant).toMatchObject({ stage: "submitted" });
    expect(back.ok && back.applicant).not.toHaveProperty("portalUpdate");
    const edited = editedApplicantRecord(changed.applicant, { ...changed.applicant.details, address: "5 MARINE DRIVE, MUMBAI" }, ctx);
    if (!edited.ok) throw new Error();
    expect(changeCancelledRecord(edited.applicant, ctx)).toEqual({ ok: false, message: "It was edited since; submit the update instead." });
  });

  it("is done when the submission reaches the payment summary again", () => {
    const changed = changeRequestedRecord(submitted(), ctx);
    if (!changed.ok) throw new Error();
    const started = applySubmissionEvent(changed.applicant, { type: "started", batchId: "b2" }, ctx);
    if (!started.ok) throw new Error(started.message);
    expect(started.applicant.batchId).toBe("b1"); // keeps its batch
    const done = applySubmissionEvent(started.applicant, { type: "submitted" }, ctx);
    expect(done.ok && done.applicant).toMatchObject({ stage: "submitted", applicationId: "2651990042239600379016" });
    expect(done.ok && done.applicant).not.toHaveProperty("portalUpdate");
  });

  it("remembers a new district after an update moved it", () => {
    const changed = changeRequestedRecord(submitted(), ctx);
    if (!changed.ok) throw new Error();
    const started = applySubmissionEvent(changed.applicant, { type: "started", batchId: "b1" }, ctx);
    if (!started.ok) throw new Error();
    const done = applySubmissionEvent(started.applicant, { type: "submitted", districtId: "517" }, ctx);
    expect(done.ok && done.applicant.portal?.districtId).toBe("517");
  });

  it("records Paid if the portal shows it paid while the update waits", () => {
    const changed = changeRequestedRecord(submitted(), ctx);
    if (!changed.ok) throw new Error();
    const paid = paidRecord(changed.applicant, { paidOn: "12/12/2026" }, ctx);
    expect(paid.ok && paid.applicant).toMatchObject({ stage: "paid" });
    expect(paid.ok && paid.applicant).not.toHaveProperty("portalUpdate");
  });
});

describe("PDF documents in an update", () => {
  it("are reported by the desktop app", () => {
    const view = {
      applicantId: "a1",
      folder: "/x",
      found: true,
      readAt: ctx.now,
      problems: [],
      slots: [
        { slot: "legal:affidavit" as const, files: ["aff-1.jpg", "aff-2.jpg"], prepared: { type: "pdf" as const, bytes: 900_000, pages: 2 } },
        { slot: "photo" as const, files: ["photo.jpg"], prepared: { type: "jpg" as const, bytes: 9000, pages: 1 } },
      ],
    };
    expect(reportFromView(view)).toMatchObject({ slots: ["legal:affidavit", "photo"], pdfSlots: ["legal:affidavit"] });
    expect(reportProblem({ folderFound: true, slots: ["photo"], fileProblems: 0, pdfSlots: ["photo"] })).toBeUndefined();
    expect(reportProblem({ folderFound: true, slots: ["photo"], fileProblems: 0, pdfSlots: ["legal:affidavit"] })).toBeDefined();
  });

  it("block an update, not a new submission", () => {
    const input = { details: submitted().details, report: report({ pdfSlots: ["legal:affidavit"] }), confirmations: [], marks: [] };
    expect(evaluateDocuments(input).complete).toBe(true);
    const updating = evaluateDocuments({ ...input, updatingOnPortal: true });
    expect(updating.complete).toBe(false);
    expect(updating.checks.find((c) => c.id === "pdf_on_update")?.message).toBe(
      "The affidavit is a PDF. When updating, the portal takes only JPG: scan it as one JPG page.",
    );
  });

  it("keep a changed applicant in Preparing until they're JPG", () => {
    const r = changeRequestedRecord(submitted({ documents: { report: report({ pdfSlots: ["legal:affidavit"] }), reportedAt: ctx.now, confirmations: [], signatureMarks: [] } }), ctx);
    expect(r.ok && r.applicant.stage).toBe("preparing");
  });
});
