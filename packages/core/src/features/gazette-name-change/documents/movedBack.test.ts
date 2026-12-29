import { describe, expect, it } from "vitest";
import type { Applicant, DocumentReport } from "@bc/contracts";
import { makeDetails } from "../applicant/testing.js";
import { formFingerprint } from "../applicant/stages.js";
import { documentsReportedRecord, editedApplicantRecord, newApplicantRecord, summaryOf } from "../applicant/records.js";
import { FOLDER_MISSING } from "./readiness.js";

const by = { id: "u1", name: "Ilyas" };
const good: DocumentReport = { folderFound: true, slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"], fileProblems: 0 };
const noPhoto = { ...good, slots: good.slots.filter((s) => s !== "photo") };
const report = (a: Applicant, r: DocumentReport, now = "2026-12-25T12:00:00Z") => documentsReportedRecord(a, r, { now });
function ready(): Applicant {
  const r = newApplicantRecord("a1", makeDetails(), { by, now: "2026-12-25T10:00:00Z" });
  if (!r.ok) throw new Error("x");
  return report({ ...r.applicant, formFingerprint: formFingerprint(r.applicant.details) }, good, "2026-12-25T11:00:00Z");
}

// Spec 0021
describe("documents in the list view", () => {
  it("gives the count and the time of the last check while ready to submit (AC 1, 2, 11)", () => {
    expect(ready().stage).toBe("ready_to_submit");
    expect(summaryOf(ready()).documentsReady).toEqual({ count: 5, checkedAt: "2026-12-25T11:00:00Z" });
    expect(summaryOf(report(ready(), good)).documentsReady?.checkedAt).toBe("2026-12-25T12:00:00Z");
    expect(summaryOf(ready())).not.toHaveProperty("documents");
  });
  it("gives neither in another stage", () => {
    expect(summaryOf({ ...ready(), stage: "submitted" }).documentsReady).toBeUndefined();
  });
});

describe("moved back from Ready to submit", () => {
  it("notes why, and when (AC 4)", () => {
    const back = report(ready(), noPhoto);
    expect(back.stage).toBe("preparing");
    expect(summaryOf(back).movedBack).toEqual({ reason: "No photo. Add photo.jpg.", at: "2026-12-25T12:00:00Z" });
  });
  it("clears when it's in order again (AC 4)", () => {
    const again = report(report(ready(), noPhoto), good);
    expect(again.stage).toBe("ready_to_submit");
    expect(again).not.toHaveProperty("movedBack");
  });
  it("follows what is wrong now, keeping when it started", () => {
    const back = report(report(ready(), noPhoto), { ...good, fileProblems: 1 }, "2026-12-25T13:00:00Z");
    expect(back.movedBack).toEqual({ reason: "1 file needs fixing.", at: "2026-12-25T12:00:00Z" });
  });
  it("sums up several problems", () => {
    expect(report(ready(), { folderFound: true, slots: [], fileProblems: 0 }).movedBack?.reason).toMatch(/^No photo\. Add photo\.jpg\. \d more things to sort out\.$/);
  });
  it("covers a folder that's gone, then found with something missing, then in order (AC 6)", () => {
    const gone = report(ready(), { folderFound: false, slots: [], fileProblems: 0 });
    expect(gone).toMatchObject({ stage: "needs_fix", movedBack: { reason: FOLDER_MISSING } });
    const found = report(gone, noPhoto);
    expect(found).toMatchObject({ stage: "preparing", movedBack: { reason: "No photo. Add photo.jpg.", at: "2026-12-25T12:00:00Z" } });
    expect(report(found, good)).not.toHaveProperty("movedBack");
  });
  it("isn't set by editing the details, nor for one that was never ready", () => {
    const edited = editedApplicantRecord(ready(), { ...makeDetails(), reason: "" }, { by, now: "2026-12-25T12:00:00Z" });
    expect(edited.ok && edited.applicant.stage).toBe("preparing");
    expect(edited.ok && edited.applicant.movedBack).toBeUndefined();
    const r = newApplicantRecord("a2", makeDetails(), { by, now: "2026-12-25T10:00:00Z" });
    expect(r.ok && report(r.applicant, noPhoto).movedBack).toBeUndefined();
  });
});
