import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { editedApplicantRecord, formGeneratedRecord, newApplicantRecord, summaryOf } from "./records.js";
import { formFingerprint } from "./stages.js";
import { makeDetails } from "./testing.js";

const ilyas = { id: "u1", name: "Ilyas" };
const huzaifa = { id: "u2", name: "Huzaifa" };
const ctx = (by = ilyas, now = "2026-12-11T10:00:00.000Z") => ({ by, now });

const created = (): Applicant => {
  const r = newApplicantRecord("a1", makeDetails(), ctx());
  if (!r.ok) throw new Error("expected ok");
  return r.applicant;
};

describe("applicant records", () => {
  it("starts a new applicant at version 1, in Preparing, recording who added it", () => {
    const a = created();
    expect(a).toMatchObject({ id: "a1", stage: "preparing", version: 1, createdBy: ilyas, updatedBy: ilyas, createdAt: "2026-12-11T10:00:00.000Z" });
  });

  it("refuses invalid details with a message per field", () => {
    const r = newApplicantRecord("a1", makeDetails({ pincode: "12" }), ctx());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.pincode).toMatch(/pincode/);
  });

  it("bumps the version and records who changed it", () => {
    const r = editedApplicantRecord(created(), makeDetails({ address: "NEW ADDRESS, THANE" }), ctx(huzaifa, "2026-12-11T11:00:00.000Z"));
    if (!r.ok) throw new Error("expected ok");
    expect(r.applicant).toMatchObject({ version: 2, createdBy: ilyas, updatedBy: huzaifa, updatedAt: "2026-12-11T11:00:00.000Z" });
  });

  // Spec 0009
  it("refuses an edit once the portal has the application", () => {
    const onPortal: Applicant = {
      ...created(),
      stage: "submitted",
      portal: { applicationId: "2651990000000000978808", districtId: "519", serviceId: "2239", createdAt: "2026-12-11T10:00:00.000Z", createdBy: ilyas },
    };
    const r = editedApplicantRecord(onPortal, makeDetails({ address: "NEW ADDRESS, THANE" }), ctx());
    expect(r).toEqual({ ok: false, errors: {}, message: "This application is already on the portal (2651990000000000978808); its details can't be changed here." });
  });

  it("allows an edit in Ready to submit and Needs fix before the portal has it", () => {
    for (const stage of ["ready_to_submit", "needs_fix"] as const) {
      const r = editedApplicantRecord({ ...created(), stage }, makeDetails({ address: "NEW ADDRESS, THANE" }), ctx());
      expect(r.ok, stage).toBe(true);
    }
  });

  it("marks the form generated and bumps the version", () => {
    const a = created();
    const g = formGeneratedRecord(a, formFingerprint(a.details), ctx(huzaifa));
    expect(g.version).toBe(2);
    expect(g.checklist?.formGenerated).toBe(true);
    expect(g.updatedBy).toEqual(huzaifa);
  });

  it("keeps the list view free of details and audit fields", () => {
    expect(Object.keys(summaryOf(created())).sort()).toEqual(["checklist", "createdBy", "id", "newName", "oldName", "source", "stage", "updatedAt"]);
  });
});
