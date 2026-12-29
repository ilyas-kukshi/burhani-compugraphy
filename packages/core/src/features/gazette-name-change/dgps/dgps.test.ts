import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { newApplicantRecord } from "../applicant/records.js";
import { makeDetails } from "../applicant/testing.js";
import { nextAction } from "../dashboard/stages.js";
import { paidRecord } from "../payments/records.js";
import { DGPS_SYSTEM, dgpsAnswerProblem, dgpsCheckedRecord, dgpsReportedRecord, dgpsRunProblem, dueForDgpsCheck } from "./records.js";
import { dgpsSearchForm, parseDgpsStatus } from "./status.js";

// Spec 0012. Shapes as DGPS answered on 16 Dec 2026; names are made up.
const page = (inner: string) => `<html><body><form method="post" action="./CitizenApplicationStatus.aspx" id="form1">
<input type="hidden" name="__EVENTTARGET" id="__EVENTTARGET" value="" />
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="/wEPDwUK+abc=" />
<input type="hidden" name="__VIEWSTATEGENERATOR" id="__VIEWSTATEGENERATOR" value="7F1B2C3D" />
<select name="ddlServiceName" id="ddlServiceName"><option value="2239">Change In Name</option></select>
<input name="txtApplicant" type="text" id="txtApplicant" /><input type="submit" name="btnSearch" value="Search" id="btnSearch" />
${inner}<span id="Label1">Helpline:  022-6131 6404</span></form></body></html>`;
const grid = (reg: string) => `<table id="grdShowDetails_Name"><tr><th>Registration Number</th><th>Old Name</th></tr>
<tr><td><span id="grdShowDetails_Name_lblRegistrationNo_0">${reg}</span></td><td><span id="grdShowDetails_Name_lbloldName_0">SANA KHAN</span></td>
<td><a id="grdShowDetails_Name_lnkBatchNo_0">View Gazzets</a></td></tr></table>`;
const status = (text: string) => `<span id="lblStatusMessage" style="color:Green;">${text}</span>`;

describe("reading DGPS's answer", () => {
  it("approved needs both the registration number and the approved line", () => {
    expect(parseDgpsStatus(page(grid("M-26516837") + status("Your application approved by DGPS.")))).toEqual({ outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." });
    expect(parseDgpsStatus(page(grid("") + status("Your application approved by DGPS.")))).toMatchObject({ outcome: "unreadable" });
    expect(parseDgpsStatus(page(grid("M-26516837") + status("")))).toMatchObject({ outcome: "unreadable" });
  });
  it("in process, or no record yet, is not decided", () => {
    expect(parseDgpsStatus(page(grid("") + status("Your application is in process")))).toEqual({ outcome: "pending", message: "Your application is in process" });
    expect(parseDgpsStatus(page(""))).toEqual({ outcome: "pending", message: "Not on DGPS's list yet" });
  });
  it("keeps a rejection word for word, entities decoded", () => {
    expect(parseDgpsStatus(page(grid("") + status("Your application rejected by DGPS. Reason : Affidavit &amp; ID proof<br/>do not match")))).toEqual({
      outcome: "rejected",
      message: "Your application rejected by DGPS. Reason : Affidavit & ID proof do not match",
    });
  });
  it("never guesses: anything else is unreadable, with DGPS's words", () => {
    expect(parseDgpsStatus(page(status("Server busy, try later")))).toEqual({ outcome: "unreadable", message: "Server busy, try later" });
    expect(parseDgpsStatus("<html>Service Unavailable</html>")).toEqual({ outcome: "unreadable" });
  });
  it("builds the search the way the page sends it", () => {
    const form = dgpsSearchForm(page(""), "2651990000000000900001");
    expect(Object.fromEntries(form)).toEqual({
      __EVENTTARGET: "",
      __VIEWSTATE: "/wEPDwUK+abc=",
      __VIEWSTATEGENERATOR: "7F1B2C3D",
      ddlServiceName: "2239",
      txtApplicant: "2651990000000000900001",
      txtRegistrationNumber: "",
      btnSearch: "Search",
    });
    expect(() => dgpsSearchForm("<html>maintenance</html>", "2651990000000000900001")).toThrow(/form/);
  });
});

const ctx = { by: DGPS_SYSTEM, now: "2026-12-17T01:35:00.000Z" };
function paid(over: Partial<Applicant> = {}): Applicant {
  const r = newApplicantRecord("a1", makeDetails(), { by: { id: "u1", name: "Ilyas" }, now: "2026-12-10T10:00:00.000Z" });
  if (!r.ok) throw new Error();
  return {
    ...r.applicant,
    stage: "paid",
    applicationId: "2651990000000000900001",
    portal: { applicationId: "2651990000000000900001", districtId: "519", serviceId: "2239", createdAt: "2026-12-12T10:00:00.000Z", createdBy: { id: "u1", name: "Ilyas" } },
    payment: { paidOn: "12/12/2026", recordedAt: "2026-12-12T11:00:00.000Z", recordedBy: { id: "u1", name: "Ilyas" } },
    ...over,
  } as Applicant;
}

describe("recording DGPS's answer", () => {
  it("approved: moves to Approved with the registration number", () => {
    const a = paid();
    const next = dgpsCheckedRecord(a, { outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." }, ctx);
    expect(next).toMatchObject({ stage: "approved", dgps: { outcome: "approved", registrationNumber: "M-26516837", checkedAt: ctx.now }, version: a.version + 1, updatedBy: DGPS_SYSTEM });
    expect(nextAction(next)).toEqual({ kind: "view_on_dgps", label: "View on DGPS" });
    expect(dueForDgpsCheck(next)).toBe(true); // watched until published (spec 0013)
  });
  it("rejected: Needs fix with DGPS's message, and File again (spec 0025)", () => {
    const next = dgpsCheckedRecord(paid(), { outcome: "rejected", message: "Rejected: photo unclear" }, ctx);
    expect(next).toMatchObject({ stage: "needs_fix", needsFix: { reason: "Rejected by DGPS: Rejected: photo unclear", action: "review", fromStage: "paid" }, dgps: { outcome: "rejected" } });
    expect(nextAction(next)).toEqual({ kind: "file_again", label: "File again" });
    expect(dueForDgpsCheck(next)).toBe(false);
  });
  it("not decided or unreadable: stays Paid, only the check is noted", () => {
    const a = paid();
    for (const outcome of ["pending", "unreadable"] as const) {
      const next = dgpsCheckedRecord(a, { outcome, message: "x" }, ctx);
      expect(next).toMatchObject({ stage: "paid", dgps: { outcome, message: "x", checkedAt: ctx.now }, version: a.version, updatedAt: a.updatedAt });
      expect(dueForDgpsCheck(next)).toBe(true);
    }
  });
  it("only Paid, unarchived applicants on the portal are due", () => {
    expect(dueForDgpsCheck(paid())).toBe(true);
    expect(dueForDgpsCheck(paid({ stage: "submitted" }))).toBe(false);
    expect(dueForDgpsCheck(paid({ archived: { at: ctx.now, by: { id: "u1", name: "Ilyas" } } }))).toBe(false);
    expect(dueForDgpsCheck(paid({ portal: undefined, applicationId: undefined }) as Applicant)).toBe(false);
  });
  it("a later payment check never moves an approved or rejected applicant back to Paid", () => {
    const approved = dgpsCheckedRecord(paid(), { outcome: "approved", registrationNumber: "M-1", message: "Your application approved by DGPS." }, ctx);
    const rejected = dgpsCheckedRecord(paid(), { outcome: "rejected", message: "no" }, ctx);
    for (const a of [approved, rejected]) expect(paidRecord(a, { paidOn: "12/12/2026" }, ctx)).toEqual({ ok: true, applicant: a });
  });
});

describe("what the desktop app reports", () => {
  it("accepts answers as the reader makes them, and nothing else", () => {
    expect(dgpsAnswerProblem({ outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." })).toBeUndefined();
    expect(dgpsAnswerProblem({ outcome: "rejected", message: "Reason: photo" })).toBeUndefined();
    expect(dgpsAnswerProblem({ outcome: "pending" })).toBeUndefined();
    expect(dgpsAnswerProblem({ outcome: "approved", message: "x" })).toMatch(/registration/);
    expect(dgpsAnswerProblem({ outcome: "approved", registrationNumber: "26516837" })).toMatch(/registration/);
    expect(dgpsAnswerProblem({ outcome: "rejected" })).toMatch(/message/);
    expect(dgpsAnswerProblem({ outcome: "maybe" })).toMatch(/outcome/);
    expect(dgpsAnswerProblem({ outcome: "pending", message: "x".repeat(501) })).toMatch(/long/);
    expect(dgpsAnswerProblem({ outcome: "pending", checkedAt: "x" })).toMatch(/Unexpected/);
  });
  it("records once: a decided applicant ignores the same decision again, and other stages are refused", () => {
    const first = dgpsReportedRecord(paid(), { outcome: "approved", registrationNumber: "M-26516837", message: "ok approved by DGPS" }, ctx);
    if (!first.ok) throw new Error(first.message);
    expect(first.applicant.stage).toBe("approved");
    // Still approved: only the check is noted; an odd answer changes nothing.
    expect(dgpsReportedRecord(first.applicant, { outcome: "approved", registrationNumber: "M-26516837" }, ctx)).toMatchObject({ ok: true, applicant: { stage: "approved", version: first.applicant.version } });
    expect(dgpsReportedRecord(first.applicant, { outcome: "pending" }, ctx)).toEqual({ ok: true, applicant: first.applicant });
    expect(dgpsReportedRecord(paid({ stage: "submitted" }), { outcome: "pending" }, ctx)).toMatchObject({ ok: false, message: "Only Paid applications are checked with DGPS." });
  });
  it("checks a run summary", () => {
    const run = { at: ctx.now, trigger: "automatic", ok: true, approved: 1, rejected: 0, pending: 2, unreadable: 0, remaining: 0 };
    expect(dgpsRunProblem(run)).toBeUndefined();
    expect(dgpsRunProblem({ ...run, ok: false, problem: "DGPS didn't answer." })).toBeUndefined();
    expect(dgpsRunProblem({ ...run, approved: -1 })).toMatch(/approved/);
    expect(dgpsRunProblem({ ...run, trigger: "cron" })).toMatch(/trigger/);
    expect(dgpsRunProblem({ ...run, extra: 1 })).toMatch(/Unexpected/);
  });
});
