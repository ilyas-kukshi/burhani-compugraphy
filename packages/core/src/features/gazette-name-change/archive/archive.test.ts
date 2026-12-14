import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { can, ROLES } from "../../../access/permissions.js";
import { editedApplicantRecord, newApplicantRecord, summaryOf } from "../applicant/records.js";
import { detailsEditable } from "../applicant/stages.js";
import { makeDetails } from "../applicant/testing.js";
import { applySubmissionEvent } from "../submission/records.js";
import { changeRequestedRecord } from "../update/records.js";
import { archiveProblem, archivedRecord, restoredRecord } from "./records.js";

// Spec 0011.
const ilyas = { id: "u1", name: "Ilyas" };
const ctx = { by: ilyas, now: "2026-12-15T10:00:00.000Z" };
function applicant(over: Partial<Applicant> = {}): Applicant {
  const r = newApplicantRecord("a1", makeDetails(), { by: ilyas, now: "2026-12-14T10:00:00.000Z" });
  if (!r.ok) throw new Error();
  return { ...r.applicant, ...over } as Applicant;
}

describe("archiving", () => {
  it("marks the applicant, keeping its stage and everything else", () => {
    const before = applicant({ stage: "submitted", applicationId: "2651990000000000900001" });
    const r = archivedRecord(before, { reason: "duplicate" }, ctx);
    if (!r.ok) throw new Error(r.message);
    expect(r.applicant.archived).toEqual({ at: ctx.now, by: ilyas, reason: "duplicate" });
    expect(r.applicant.stage).toBe("submitted");
    expect(r.applicant.details).toEqual(before.details);
    expect(r.applicant.version).toBe(before.version + 1);
    expect(summaryOf(r.applicant).archived).toMatchObject({ reason: "duplicate" });
  });

  it("takes no reason, and refuses a bad one", () => {
    expect(archivedRecord(applicant(), {}, ctx).ok).toBe(true);
    expect(archiveProblem({ reason: "x".repeat(121) })).toMatch(/120/);
    expect(archiveProblem({ reason: "<b>" })).toMatch(/letters/);
    expect(archiveProblem({ reason: "ok", other: 1 } as never)).toMatch(/Unexpected/);
  });

  it("is refused while the app is submitting it, and twice", () => {
    const running = applicant({ stage: "ready_to_submit", submission: { batchId: "b1", startedAt: ctx.now, startedBy: ilyas } } as Partial<Applicant>);
    expect(archivedRecord(running, {}, ctx)).toMatchObject({ ok: false, message: "Wait for the submission to finish." });
    const once = archivedRecord(applicant(), {}, ctx);
    if (!once.ok) throw new Error();
    expect(archivedRecord(once.applicant, {}, ctx)).toMatchObject({ ok: false, message: "It's already archived." });
  });

  it("restores it exactly as it was, minus the mark", () => {
    const before = applicant({ stage: "needs_fix" });
    const archived = archivedRecord(before, { reason: "test" }, ctx);
    if (!archived.ok) throw new Error();
    const restored = restoredRecord(archived.applicant, ctx);
    if (!restored.ok) throw new Error(restored.message);
    expect(restored.applicant).not.toHaveProperty("archived");
    expect(restored.applicant.stage).toBe("needs_fix");
    expect(restored.applicant.details).toEqual(before.details);
    expect(restoredRecord(before, ctx)).toMatchObject({ ok: false, message: "It isn't archived." });
  });

  it("makes it read-only and keeps it out of submitting and changing", () => {
    const r = archivedRecord(applicant({ stage: "ready_to_submit" }), {}, ctx);
    if (!r.ok) throw new Error();
    const a = r.applicant;
    expect(detailsEditable(a)).toBe(false);
    expect(editedApplicantRecord(a, { ...a.details, address: "1 NEW ROAD, THANE" }, ctx)).toMatchObject({ ok: false, message: "It's archived; an Owner can restore it." });
    expect(applySubmissionEvent(a, { type: "started", batchId: "b1" }, ctx)).toMatchObject({ ok: false });
    const sub = archivedRecord(applicant({ stage: "submitted", portal: { applicationId: "2651990000000000900001", districtId: "519", serviceId: "2239", createdAt: ctx.now, createdBy: ilyas } } as Partial<Applicant>), {}, ctx);
    if (!sub.ok) throw new Error();
    expect(changeRequestedRecord(sub.applicant, ctx)).toMatchObject({ ok: false });
  });

  it("is open to Staff; restoring only to Owners", () => {
    const staff = { id: "s1", role: "staff" as const, active: true };
    const owner = { id: "o1", role: "owner" as const, active: true };
    expect(can(staff, "applicants.archive", undefined, ROLES)).toBe(true);
    expect(can(staff, "applicants.restore", undefined, ROLES)).toBe(false);
    expect(can(owner, "applicants.restore", undefined, ROLES)).toBe(true);
  });
});
