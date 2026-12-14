import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { makeDetails } from "../applicant/testing.js";
import { paymentFor, paymentRows, type PortalTable } from "./history.js";
import { paidRecord, paymentProblem } from "./records.js";

const ilyas = { id: "u1", name: "Ilyas" };
const ctx = { by: ilyas, now: "2026-12-12T10:00:00.000Z" };

// As on the real list (12 Dec 2026): columns found by name; IDs are long digit strings.
const table: PortalTable = {
  headers: ["Sr.No", "Application ID", "Service Name", "Payment Date", "Current Status", "Pending User Action", "Payment Receipt", "Department Dashboard"],
  rows: [
    { cells: ["1", "2651990000000000978808", "Gazzette Part 2 for Change in Name", "12/12/2026", "Under Scrutiny", "", "Download", "Go To Department Dashboard"], links: [null, null, null, null, null, null, "https://aaplesarkar.mahaonline.gov.in/en/Receipt?id=1", null] },
    { cells: ["2", "2651990000000000978900", "Gazzette Part 2 for Change in Name", "", "Payment Pending", "", "", ""], links: [null, null, null, null, null, null, null, null] },
    { cells: ["", "Total", "", "", "", "", "", ""], links: [] },
  ],
};

// Spec 0006 AC 1.
describe("the portal's list", () => {
  it("reads each application's payment by column name", () => {
    expect(paymentRows(table)).toEqual([
      { applicationId: "2651990000000000978808", service: "Gazzette Part 2 for Change in Name", paidOn: "12/12/2026", status: "Under Scrutiny", receiptUrl: "https://aaplesarkar.mahaonline.gov.in/en/Receipt?id=1" },
      { applicationId: "2651990000000000978900", service: "Gazzette Part 2 for Change in Name", status: "Payment Pending" },
    ]);
  });

  it("says paid only for the right application, with a date", () => {
    const rows = paymentRows(table);
    expect(paymentFor(rows, "2651990000000000978808")?.paidOn).toBe("12/12/2026");
    expect(paymentFor(rows, "2651990000000000978900")).toBeUndefined();
    expect(paymentFor(rows, "999")).toBeUndefined();
  });

  it("reads the payment date however the portal writes it, as dd/mm/yyyy", () => {
    const one = (date: string) =>
      paymentRows({ headers: ["Application ID", "Payment Date"], rows: [{ cells: ["2651990000000000978808", date], links: [] }] })[0]?.paidOn;
    expect(one("12/12/2026")).toBe("12/12/2026");
    expect(one("12-12-2026")).toBe("12/12/2026");
    expect(one("2/1/2026")).toBe("02/01/2026");
    expect(one("12/12/2026 07:45:12 PM")).toBe("12/12/2026");
    expect(one("12-Dec-2026")).toBe("12/12/2026");
    expect(one("12 Dec 2026 19:45")).toBe("12/12/2026");
    expect(one("2026-12-12")).toBe("12/12/2026");
    expect(one("")).toBeUndefined();
    expect(one("-")).toBeUndefined();
    expect(one("NA")).toBeUndefined();
    expect(one("31/02/2026")).toBeUndefined();
  });

  it("finds the columns under slightly different names", () => {
    const rows = paymentRows({
      headers: ["Sr. No.", "Application No.", "Date of Payment", "Status", "Receipt"],
      rows: [{ cells: ["1", "2651 9900 0000 0000 978808", "12/12/2026", "Under Scrutiny", "Download"], links: [null, null, null, null, "https://aaplesarkar.mahaonline.gov.in/en/Payment/Receipt?x=1"] }],
    });
    expect(rows).toEqual([{ applicationId: "2651990000000000978808", paidOn: "12/12/2026", status: "Under Scrutiny", receiptUrl: "https://aaplesarkar.mahaonline.gov.in/en/Payment/Receipt?x=1" }]);
  });

  it("finds nothing in a table without the column", () => {
    expect(paymentRows({ headers: ["Name"], rows: [{ cells: ["x"], links: [] }] })).toEqual([]);
  });
});

function submitted(over: Partial<Applicant> = {}): Applicant {
  return {
    id: "a1",
    oldName: { first: "JON", last: "DOE" },
    newName: { first: "JOHN", last: "DOE" },
    source: "generated_form",
    stage: "submitted",
    details: makeDetails(),
    applicationId: "2651990000000000978808",
    portal: { applicationId: "2651990000000000978808", districtId: "519", serviceId: "2239", createdAt: ctx.now, createdBy: ilyas },
    version: 4,
    createdAt: ctx.now,
    createdBy: ilyas,
    updatedAt: ctx.now,
    updatedBy: ilyas,
    ...over,
  };
}

// Spec 0006 AC 2, 9.
describe("recording a payment", () => {
  it("moves Submitted to Paid with the portal's date, without bumping the version", () => {
    const r = paidRecord(submitted(), { paidOn: "12/12/2026", amount: 500, reference: "MH-123/45" }, ctx);
    expect(r.ok && r.applicant).toMatchObject({ stage: "paid", version: 4, payment: { paidOn: "12/12/2026", amount: 500, reference: "MH-123/45", recordedBy: ilyas } });
  });

  it("is idempotent and never goes back", () => {
    const paid = paidRecord(submitted(), { paidOn: "12/12/2026" }, ctx);
    const again = paidRecord((paid as { applicant: Applicant }).applicant, { paidOn: "13/12/2026" }, ctx);
    expect(again.ok && again.applicant.payment?.paidOn).toBe("12/12/2026");
  });

  it("pays any application the portal has, Needs fix included; never one it doesn't", () => {
    const fixing = submitted({ stage: "needs_fix", needsFix: { reason: "x", action: "retry_automation", fromStage: "ready_to_submit" } } as Partial<Applicant>);
    const r = paidRecord(fixing, { paidOn: "12/12/2026" }, ctx);
    expect(r.ok && r.applicant.stage).toBe("paid");
    expect(r.ok && r.applicant).not.toHaveProperty("needsFix");
    const { portal: _p, applicationId: _a, ...notOnPortal } = submitted({ stage: "ready_to_submit" });
    expect(paidRecord(notOnPortal as Applicant, { paidOn: "12/12/2026" }, ctx).ok).toBe(false);
  });

  it("checks what arrives", () => {
    expect(paymentProblem({ paidOn: "12/12/2026" })).toBeUndefined();
    expect(paymentProblem({ paidOn: "2026-12-12" })).toMatch(/dd\/mm/);
    expect(paymentProblem({ paidOn: "31/02/2026" })).toMatch(/dd\/mm/);
    expect(paymentProblem({ paidOn: "12/12/2026", amount: -5 })).toMatch(/amount/);
    expect(paymentProblem({ paidOn: "12/12/2026", reference: "<script>" })).toMatch(/reference/);
    expect(paymentProblem({ paidOn: "12/12/2026", path: "/x" })).toMatch(/Unexpected/);
  });
});
