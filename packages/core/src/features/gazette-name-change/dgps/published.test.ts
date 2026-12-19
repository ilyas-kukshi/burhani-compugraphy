import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { newApplicantRecord } from "../applicant/records.js";
import { makeDetails } from "../applicant/testing.js";
import { DGPS_SYSTEM, dgpsAnswerProblem, dgpsCheckedRecord, dgpsReportedRecord, dueForDgpsCheck } from "./records.js";
import { dgpsGazetteForm, parseDgpsStatus } from "./status.js";

// Spec 0013. The page state is base64; the link's CommandArgument holds the batch number (seen 17 Dec 2026).
const state = (batch?: string) =>
  btoa(`\x0f\x05\x0b_!ItemCount\x02\x01d\x05\x04Text\x05\x0aM-26489296dd${batch ? `\x05\x0fCommandArgument\x05\x04${batch}dd` : ""}\x05\x22Your application approved by DGPS.`);
const page = (link: string, batch?: string) => `<form><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="${state(batch)}" />
<input name="txtApplicant" type="text" id="txtApplicant" />
<span id="grdShowDetails_Name_lblRegistrationNo_0">M-26489296</span>
<a id="grdShowDetails_Name_lnkBatchNo_0" ${link}>View Gazzets</a>
<span id="lblStatusMessage">Your application approved by DGPS.</span></form>`;

describe("reading publication from DGPS's page", () => {
  it("published: View Gazzets works and the batch number comes from the page state", () => {
    expect(parseDgpsStatus(page(`href="javascript:__doPostBack('grdShowDetails_Name$ctl02$lnkBatchNo','')"`, "3389"))).toEqual({
      outcome: "approved",
      registrationNumber: "M-26489296",
      message: "Your application approved by DGPS.",
      gazetteBatch: "3389",
    });
  });
  it("not published: the link is empty, no batch", () => {
    expect(parseDgpsStatus(page(""))).not.toHaveProperty("gazetteBatch");
  });
  it("a working link without a readable batch is not taken as published", () => {
    expect(parseDgpsStatus(page(`href="javascript:__doPostBack('grdShowDetails_Name$ctl02$lnkBatchNo','')"`))).not.toHaveProperty("gazetteBatch");
  });
});

const ctx = { by: DGPS_SYSTEM, now: "2026-12-24T01:35:00.000Z" };
function approved(over: Partial<Applicant> = {}): Applicant {
  const r = newApplicantRecord("a1", makeDetails(), { by: { id: "u1", name: "Ilyas" }, now: "2026-12-10T10:00:00.000Z" });
  if (!r.ok) throw new Error();
  return {
    ...r.applicant,
    stage: "approved",
    applicationId: "2651990000000000900001",
    portal: { applicationId: "2651990000000000900001", districtId: "519", serviceId: "2239", createdAt: "2026-12-12T10:00:00.000Z", createdBy: { id: "u1", name: "Ilyas" } },
    payment: { paidOn: "12/12/2026", recordedAt: "2026-12-12T11:00:00.000Z", recordedBy: { id: "u1", name: "Ilyas" } },
    dgps: { outcome: "approved", registrationNumber: "M-26489296", checkedAt: "2026-12-17T01:35:00.000Z", decidedAt: "2026-12-14T01:35:00.000Z" },
    ...over,
  } as Applicant;
}
const publishedAnswer = { outcome: "approved" as const, registrationNumber: "M-26489296", message: "Your application approved by DGPS.", gazetteBatch: "3389" };

describe("recording publication", () => {
  it("Approved applicants are watched until published", () => {
    expect(dueForDgpsCheck(approved())).toBe(true);
    expect(dueForDgpsCheck(approved({ stage: "published", gazette: { batch: "3389", seenAt: ctx.now } }))).toBe(false);
  });
  it("published: moves to Published with the batch; the decision date is kept", () => {
    const next = dgpsCheckedRecord(approved(), publishedAnswer, ctx);
    expect(next).toMatchObject({ stage: "published", gazette: { batch: "3389", seenAt: ctx.now }, dgps: { decidedAt: "2026-12-14T01:35:00.000Z", checkedAt: ctx.now }, updatedBy: DGPS_SYSTEM });
    expect(dueForDgpsCheck(next)).toBe(false);
    const r = dgpsReportedRecord(next, publishedAnswer, ctx);
    expect(r).toEqual({ ok: true, applicant: next });
  });
  it("still approved: only the check is noted, the decision date kept", () => {
    const a = approved();
    const next = dgpsCheckedRecord(a, { outcome: "approved", registrationNumber: "M-26489296" }, ctx);
    expect(next).toMatchObject({ stage: "approved", version: a.version, dgps: { checkedAt: ctx.now, decidedAt: "2026-12-14T01:35:00.000Z" } });
  });
  it("a Paid applicant found already published goes straight to Published", () => {
    const paid = approved({ stage: "paid", dgps: undefined } as Partial<Applicant>);
    const next = dgpsCheckedRecord(paid, publishedAnswer, ctx);
    expect(next).toMatchObject({ stage: "published", gazette: { batch: "3389" }, dgps: { outcome: "approved", decidedAt: ctx.now } });
  });
  it("a first decision gets its date", () => {
    const paid = approved({ stage: "paid", dgps: undefined } as Partial<Applicant>);
    expect(dgpsCheckedRecord(paid, { outcome: "approved", registrationNumber: "M-1234567" }, ctx)).toMatchObject({ stage: "approved", dgps: { decidedAt: ctx.now } });
    expect(dgpsCheckedRecord(paid, { outcome: "rejected", message: "x" }, ctx)).toMatchObject({ dgps: { decidedAt: ctx.now } });
  });
  it("checks the batch number", () => {
    expect(dgpsAnswerProblem(publishedAnswer)).toBeUndefined();
    expect(dgpsAnswerProblem({ ...publishedAnswer, gazetteBatch: "33 89" })).toMatch(/batch/);
    expect(dgpsAnswerProblem({ outcome: "pending", gazetteBatch: "3389" })).toMatch(/batch/);
  });
});

describe("asking for the issue", () => {
  it("posts the View Gazzets link back with the page's fields", () => {
    const form = dgpsGazetteForm(page(`href="javascript:__doPostBack('grdShowDetails_Name$ctl02$lnkBatchNo','')"`, "3389"), "2651990000000000900001");
    expect(Object.fromEntries(form)).toMatchObject({
      __EVENTTARGET: "grdShowDetails_Name$ctl02$lnkBatchNo",
      __EVENTARGUMENT: "",
      ddlServiceName: "2239",
      txtApplicant: "2651990000000000900001",
      __VIEWSTATE: state("3389"),
    });
    expect(form.has("btnSearch")).toBe(false);
  });
  it("reads the link as DGPS really writes it, quotes as &#39; (19 Dec 2026)", () => {
    const real = page(`href="javascript:__doPostBack(&#39;grdShowDetails_Name$ctl02$lnkBatchNo&#39;,&#39;&#39;)" style="color:#0066FF;"`, "3389");
    expect(dgpsGazetteForm(real, "2651990000000000900001").get("__EVENTTARGET")).toBe("grdShowDetails_Name$ctl02$lnkBatchNo");
    expect(parseDgpsStatus(real)).toMatchObject({ gazetteBatch: "3389" });
  });
  it("refuses when the link isn't working yet", () => {
    expect(() => dgpsGazetteForm(page(""), "2651990000000000900001")).toThrow("This application isn't in the gazette yet.");
  });
});
