import { describe, expect, it } from "vitest";
import type { ApplicantDetails } from "@bc/contracts";
import { formFingerprint } from "@bc/core";
import { MockApiClient } from "./MockApiClient.js";

const details = (overrides: Partial<ApplicantDetails> = {}): ApplicantDetails => ({
  source: "generated_form",
  oldName: { first: "anita", last: "desai" },
  newName: { first: "anita", middle: "suresh", last: "patil" },
  reason: "marriage",
  address: "12 shanti nagar, thane",
  pincode: "400601",
  formMobile: "9876543210",
  minor: false,
  location: {},
  ...overrides,
});

describe("MockApiClient: applicants", () => {
  it("creates an applicant in Preparing, normalised, with its checklist", async () => {
    const api = new MockApiClient();
    const created = await api.createApplicant(details());
    expect(created.stage).toBe("preparing");
    expect(created.details.newName).toEqual({ first: "ANITA", middle: "SURESH", last: "PATIL" });
    expect(created.newName).toEqual(created.details.newName);
    expect(created.checklist).toEqual({ detailsMissing: 0, formGenerated: false, documents: { linked: false, checked: 0, total: 0 } });
    expect((await api.listApplicants()).some((a) => a.id === created.id)).toBe(true);
  });

  it("saves incomplete details and counts what's missing", async () => {
    const created = await new MockApiClient().createApplicant(details({ source: "handwritten_form", reason: "", pincode: "" }));
    expect(created.checklist).toEqual({ detailsMissing: 2, documents: { linked: false, checked: 0, total: 0 } });
  });

  it("refuses invalid details", async () => {
    await expect(new MockApiClient().createApplicant(details({ oldName: { first: "R.K.", last: "X" } }))).rejects.toThrow();
  });

  it("returns the full applicant, details included", async () => {
    const api = new MockApiClient();
    const created = await api.createApplicant(details());
    expect((await api.getApplicant(created.id)).details.address).toBe("12 SHANTI NAGAR, THANE");
  });

  it("gives every sample applicant details, so any row can be edited", async () => {
    const api = new MockApiClient();
    for (const a of await api.listApplicants()) {
      const full = await api.getApplicant(a.id);
      expect(full.details.oldName).toEqual(a.oldName);
      expect(full.details.newName).toEqual(a.newName);
    }
  });

  it("updates details and moves the stage per the edit rules", async () => {
    const api = new MockApiClient();
    // ap-21 is in Needs fix: "Address is 112 characters", action edit_details, from Preparing
    const updated = await api.updateApplicant("ap-21", { ...(await api.getApplicant("ap-21")).details, address: "SHORTER ADDRESS, AIROLI" });
    expect(updated.stage).toBe("preparing");
    expect(updated.needsFix).toBeUndefined();
    expect(updated.details.address).toBe("SHORTER ADDRESS, AIROLI");
  });

  it("records that the form was generated, with what was printed", async () => {
    const api = new MockApiClient();
    const created = await api.createApplicant(details());
    const marked = await api.markFormGenerated(created.id, formFingerprint(created.details));
    expect(marked.checklist?.formGenerated).toBe(true);
    expect(marked.formFingerprint).toBe(formFingerprint(created.details));
  });

  it("provides the settings, including the default mobile printed on forms", async () => {
    expect((await new MockApiClient().getSettings()).formMobile).toMatch(/^\d{10}$/);
  });

  it("rejects unknown applicants", async () => {
    await expect(new MockApiClient().getApplicant("nope")).rejects.toThrow();
  });
});
