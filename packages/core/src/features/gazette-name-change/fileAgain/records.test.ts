import { describe, expect, it } from "vitest";
import type { Applicant, DocumentReport } from "@bc/contracts";
import { editedApplicantRecord, newApplicantRecord, summaryOf } from "../applicant/records.js";
import { detailsEditable, formFingerprint } from "../applicant/stages.js";
import { makeDetails } from "../applicant/testing.js";
import { filterApplicants } from "../dashboard/filter.js";
import { nextAction } from "../dashboard/stages.js";
import { dgpsCheckedRecord } from "../dgps/records.js";
import { applySubmissionEvent } from "../submission/records.js";
import { paidRecord } from "../payments/records.js";
import { archivedRecord } from "../archive/records.js";
import { filedAgainRecord, fileAgainCheck, rejectedByDgps, rejectionReason } from "./records.js";

// Spec 0025.
const ilyas = { id: "u1", name: "Ilyas" };
const at = (day: string) => ({ by: ilyas, now: `2026-12-${day}T10:00:00.000Z` });
const OLD = "2651990000000000900001";
const NEW = "2651990000000000900002";
const A = "a".repeat(64);
const B = "b".repeat(64);
const MESSAGE = "Your application is in rejected due to Document not seen properly and readable.";
const report = (contents?: string, over: Partial<DocumentReport> = {}): DocumentReport => ({
  folderFound: true,
  slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form"],
  fileProblems: 0,
  ...(contents ? { contents } : {}),
  ...over,
});
const withReport = (a: Applicant, r: DocumentReport): Applicant => ({ ...a, documents: { confirmations: [], signatureMarks: [], ...a.documents, report: r } });

function submit(a: Applicant, id: string, batchId: string, day: string): Applicant {
  let next = a;
  for (const event of [{ type: "started", batchId }, { type: "creating" }, { type: "created", applicationId: id, districtId: "519" }, { type: "submitted" }] as const) {
    const r = applySubmissionEvent(next, event, at(day));
    if (!r.ok) throw new Error(r.message);
    next = r.applicant;
  }
  const paid = paidRecord(next, { paidOn: `${day}/12/2026`, reference: `T${day}` }, at(day));
  if (!paid.ok) throw new Error(paid.message);
  return paid.applicant;
}
function rejected(contents: string | undefined = A): Applicant {
  const made = newApplicantRecord("a1", makeDetails(), at("11"));
  if (!made.ok) throw new Error();
  const ready: Applicant = withReport({ ...made.applicant, stage: "ready_to_submit", serial: 17, formFingerprint: formFingerprint(made.applicant.details) }, report(contents));
  delete ready.checklist;
  return dgpsCheckedRecord(submit(ready, OLD, "b1", "12"), { outcome: "rejected", message: MESSAGE }, at("17"));
}
const again = (a: Applicant, day = "20") => {
  const r = filedAgainRecord(a, at(day));
  if (!r.ok) throw new Error(r.message);
  return r.applicant;
};

describe("filing again after a DGPS rejection", () => {
  it("goes straight to Ready to submit as a new application, keeping the row and the old application", () => {
    const before = withReport(rejected(), report(B));
    const next = again(before);
    expect(next).toMatchObject({ id: "a1", serial: 17, stage: "ready_to_submit", version: before.version + 1, updatedBy: ilyas });
    for (const gone of ["needsFix", "applicationId", "portal", "payment", "dgps", "batchId", "submission", "filedDocuments", "filedDetails"]) expect(next).not.toHaveProperty(gone);
    expect(next.earlier).toEqual([
      {
        applicationId: OLD,
        portal: before.portal,
        payment: before.payment,
        rejection: before.dgps,
        batchId: "b1",
        details: before.details,
        filedAgainAt: at("20").now,
        filedAgainBy: ilyas,
      },
    ]);
  });

  it("the new application is submitted, paid and decided on its own", () => {
    const paid = submit(again(withReport(rejected(), report(B))), NEW, "b2", "21");
    expect(paid).toMatchObject({ stage: "paid", applicationId: NEW, batchId: "b2", payment: { paidOn: "21/12/2026" } });
    const approved = dgpsCheckedRecord(paid, { outcome: "approved", registrationNumber: "M-26516837" }, at("23"));
    expect(approved).toMatchObject({ stage: "approved", dgps: { registrationNumber: "M-26516837", decidedAt: at("23").now } });
    expect(approved.earlier).toHaveLength(1);
  });

  it("a second rejection can be filed again too", () => {
    const second = dgpsCheckedRecord(submit(again(withReport(rejected(), report(B))), NEW, "b2", "21"), { outcome: "rejected", message: "Photo unclear" }, at("24"));
    expect(rejectedByDgps(second)).toBe(true);
    expect(summaryOf(second).filedAgain?.count).toBe(1);
    const third = again(withReport(second, report("c".repeat(64))), "25");
    expect(third.earlier!.map((e) => e.applicationId)).toEqual([OLD, NEW]);
    expect(summaryOf(third).filedAgain).toEqual({ count: 2, rejectedAt: at("24").now, reason: "Photo unclear", applicationIds: [OLD, NEW] });
  });

  it("is only for applications DGPS rejected", () => {
    const paid = submit(again(withReport(rejected(), report(B))), NEW, "b2", "21");
    expect(filedAgainRecord(paid, at("22"))).toEqual({ ok: false, message: "Only applications rejected by DGPS can be filed again." });
    const archived = archivedRecord(rejected(), {}, at("18"));
    if (!archived.ok) throw new Error();
    expect(filedAgainRecord(archived.applicant, at("22"))).toMatchObject({ ok: false });
  });
});

describe("what has to be in order first", () => {
  it("nothing, when details, form and documents are fine", () => {
    expect(fileAgainCheck(withReport(rejected(), report(B)))).toEqual({ problems: [], documents: "changed" });
  });

  it("says when the documents are the same as last time, or it can't tell; neither stops it", () => {
    expect(fileAgainCheck(rejected()).documents).toBe("same");
    expect(fileAgainCheck(withReport(rejected(), report())).documents).toBe("unknown");
    const { filedDocuments: _f, ...older } = withReport(rejected(), report(B));
    expect(fileAgainCheck(older).documents).toBe("unknown");
    expect(filedAgainRecord(rejected(), at("20")).ok).toBe(true);
  });

  it("remembers the documents at the rejection, for applications submitted before the app did", () => {
    const { filedDocuments: _f, ...paid } = submit(again(withReport(rejected(), report(B))), NEW, "b2", "21");
    expect(dgpsCheckedRecord(paid, { outcome: "rejected", message: "x" }, at("24")).filedDocuments).toBe(B);
  });

  it("lists every problem, and refuses with them", () => {
    const noPhoto = withReport(rejected(), report(B, { slots: ["photo_proof:aadhaar", "address_proof:aadhaar", "application_form"], fileProblems: 1 }));
    const { problems } = fileAgainCheck(noPhoto);
    expect(problems).toHaveLength(2);
    expect(problems.join(" ")).toMatch(/photo/i);
    expect(filedAgainRecord(noPhoto, at("20"))).toEqual({ ok: false, message: problems.join(" ") });
    expect(fileAgainCheck(withReport(rejected(), { folderFound: false, slots: [], fileProblems: 0 })).problems).toEqual(["Can't find the documents folder. Link it again."]);
    const { documents: _d, ...never } = rejected();
    expect(fileAgainCheck(never).problems).toEqual(["Link the documents folder first, in the desktop app."]);
  });

  it("asks for the form again when a printed detail changed", () => {
    const a = withReport(rejected(), report(B));
    const edited = editedApplicantRecord(a, { ...a.details, address: "14 SHANTI NAGAR, THANE" }, at("18"));
    if (!edited.ok) throw new Error();
    expect(fileAgainCheck(edited.applicant).problems).toEqual(["The printed form no longer matches the details. Generate it again and get it signed again."]);
    const missing = editedApplicantRecord(a, { ...a.details, address: "" }, at("18"));
    if (!missing.ok) throw new Error();
    expect(fileAgainCheck(missing.applicant).problems[0]).toBe("1 detail is missing. Edit the details.");
  });
});

describe("editing a rejected application", () => {
  it("is allowed, stays in Needs fix, and keeps the details as they were filed", () => {
    const a = withReport(rejected(), report(B));
    expect(detailsEditable(a)).toBe(true);
    expect(detailsEditable(summaryOf(a))).toBe(true);
    const once = editedApplicantRecord(a, { ...a.details, newName: { first: "RAVI", middle: "KUMAR", last: "VARMA" }, source: "handwritten_form" }, at("18"));
    if (!once.ok) throw new Error();
    expect(once.applicant).toMatchObject({ stage: "needs_fix", needsFix: a.needsFix, applicationId: OLD, filedDetails: a.details });
    const twice = editedApplicantRecord(once.applicant, { ...once.applicant.details, reason: "SPELLING" }, at("19"));
    if (!twice.ok) throw new Error();
    const next = again(twice.applicant);
    expect(next.details.newName.last).toBe("VARMA");
    expect(next.earlier![0]!.details.newName.last).toBe("VERMA");
  });

  it("other applications on the portal stay read-only", () => {
    const paid = submit(again(withReport(rejected(), report(B))), NEW, "b2", "21");
    expect(detailsEditable(paid)).toBe(false);
  });
});

describe("on the dashboard", () => {
  it("offers File again, and marks the row afterwards without sending the whole record", () => {
    expect(nextAction(summaryOf(rejected()))).toEqual({ kind: "file_again", label: "File again" });
    const s = summaryOf(again(withReport(rejected(), report(B))));
    expect(s.filedAgain).toEqual({ count: 1, rejectedAt: at("17").now, reason: MESSAGE, applicationIds: [OLD] });
    for (const key of ["earlier", "filedDetails", "filedDocuments"]) expect(s).not.toHaveProperty(key);
    expect(summaryOf(rejected())).not.toHaveProperty("filedAgain");
  });

  it("an earlier application ID still finds the applicant", () => {
    const s = summaryOf(submit(again(withReport(rejected(), report(B))), NEW, "b2", "21"));
    expect(filterApplicants([s], { query: OLD })).toHaveLength(1);
    expect(filterApplicants([s], { query: "900002" })).toHaveLength(1);
    expect(filterApplicants([s], { query: "900003" })).toHaveLength(0);
  });

  it("shortens DGPS's reason without changing it", () => {
    expect(rejectionReason(MESSAGE)).toBe("Document not seen properly and readable.");
    expect(rejectionReason("Your application rejected by DGPS. Reason: photo unclear")).toBe("photo unclear");
    expect(rejectionReason("Photo unclear")).toBe("Photo unclear");
    expect(rejectionReason(undefined)).toBe("no reason given");
  });
});
