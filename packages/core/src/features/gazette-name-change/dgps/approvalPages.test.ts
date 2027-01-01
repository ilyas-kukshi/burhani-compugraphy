import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { makeApplicant } from "../dashboard/testing.js";
import { isSelectable, selectionKind, toggleSelected } from "../dashboard/selection.js";
import { summaryOf } from "../applicant/records.js";
import { dgpsCheckedRecord } from "./records.js";
import { approvalDays, approvalPageRecord, approvalPagesProblem } from "./approvalPages.js";

// Spec 0027.
const by = { id: "p1", name: "Ilyas" };
const ctx = { by, now: "2027-01-02T05:00:00.000Z" };
const approved = (serial: number, decidedAt?: string, printed = false) =>
  makeApplicant({
    id: `a${serial}`,
    serial,
    stage: "approved",
    applicationId: "2651990000000000900001",
    dgps: { outcome: "approved", registrationNumber: "M-26500001", checkedAt: "2027-01-01T05:00:00.000Z", ...(decidedAt ? { decidedAt } : {}) },
    ...(printed ? { approvalPage: { at: "2027-01-01T06:00:00.000Z", by } } : {}),
  });
const record = (a = approved(1, "2027-01-01T05:00:00.000Z")) => ({ ...a, version: 3, createdAt: a.updatedAt, updatedBy: by }) as Applicant;

describe("approvalDays", () => {
  it("groups by India's day, newest first, unknown last, in Sr. No. order, counting those not printed", () => {
    const days = approvalDays([
      approved(1),
      approved(5, "2027-01-01T18:35:00.000Z"), // 12:05 am on 2 Jan in India
      approved(4, "2027-01-01T18:25:00.000Z"), // 11:55 pm on 1 Jan
      approved(3, "2027-01-01T02:00:00.000Z", true),
      approved(2, "2026-12-30T02:00:00.000Z", true),
    ]);
    expect(days.map((d) => [d.day, d.applicants.map((a) => a.serial), d.left])).toEqual([
      ["2027-01-02", [5], 1],
      ["2027-01-01", [3, 4], 1],
      ["2026-12-30", [2], 0],
      ["", [1], 1],
    ]);
    expect(days[1]!.seenAt).toBe("2027-01-01T02:00:00.000Z");
    expect(days[3]!.seenAt).toBeUndefined();
  });
});

describe("approvalPageRecord", () => {
  it("marks, marks again with a new date, and clears", () => {
    const first = approvalPageRecord(record(), true, ctx);
    expect(first).toMatchObject({ ok: true, applicant: { stage: "approved", approvalPage: { at: ctx.now, by }, version: 4 } });
    const printed = (first as { applicant: Applicant }).applicant;
    expect(approvalPageRecord(printed, true, { by, now: "2027-01-03T05:00:00.000Z" })).toMatchObject({ applicant: { approvalPage: { at: "2027-01-03T05:00:00.000Z" } } });
    const cleared = approvalPageRecord(printed, false, ctx) as { applicant: Applicant };
    expect(cleared.applicant).not.toHaveProperty("approvalPage");
    expect((approvalPageRecord(cleared.applicant, false, ctx) as { applicant: Applicant }).applicant).toBe(cleared.applicant);
    expect(summaryOf(printed).approvalPage).toEqual({ at: ctx.now, by });
  });
  it("works for Published too, and no other stage", () => {
    expect(approvalPageRecord({ ...record(), stage: "published" }, true, ctx).ok).toBe(true);
    expect(approvalPageRecord({ ...record(), stage: "paid" }, true, ctx).ok).toBe(false);
  });
  it("is kept by later DGPS checks and by publication", () => {
    const printed = record(approved(1, "2027-01-01T05:00:00.000Z", true));
    const answer = { outcome: "approved" as const, registrationNumber: "M-26500001" };
    expect(dgpsCheckedRecord(printed, answer, ctx).approvalPage).toBeDefined();
    expect(dgpsCheckedRecord(printed, { ...answer, gazetteBatch: "3400" }, ctx)).toMatchObject({ stage: "published", approvalPage: { by } });
  });
});

it("approvalPagesProblem accepts ids and printed only", () => {
  expect(approvalPagesProblem({ ids: ["a"], printed: true })).toBeUndefined();
  for (const bad of [null, [], {}, { ids: [], printed: true }, { ids: [1], printed: true }, { ids: ["a"] }, { ids: ["a"], printed: true, x: 1 }]) expect(approvalPagesProblem(bad)).toBeTruthy();
});

it("Approved applicants can be ticked, apart from other kinds", () => {
  const a = approved(1);
  const published = makeApplicant({ id: "g1", stage: "published" });
  expect(isSelectable(a)).toBe(true);
  expect([...toggleSelected(new Set(["g1"]), a, [a, published])]).toEqual(["a1"]);
  expect(selectionKind(new Set(["a1"]), [a, published])).toBe("approved");
});
