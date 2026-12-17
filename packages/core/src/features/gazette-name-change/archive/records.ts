import type { Applicant, ArchiveRequest, PermissionName } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";

/**
 * Archiving (spec 0011): a mark on the applicant, never a stage. Nothing is deleted; restoring removes the
 * mark and the applicant is exactly where it was. Pure, so the backend and the sample client agree.
 */
export type ArchiveResult = { ok: true; applicant: Applicant } | { ok: false; message: string };

export const ARCHIVED_MESSAGE = "It's archived; an Owner can restore it.";

/**
 * Actions an archived applicant refuses: it's read-only and can't be submitted. Viewing, restoring and
 * recording a payment the portal really took stay allowed.
 */
const REFUSED_WHEN_ARCHIVED: ReadonlySet<PermissionName> = new Set<PermissionName>(["applicants.edit", "applicants.generateForm", "applicants.submit"]);
export const archivedRefuses = (a: Pick<Applicant, "archived">, action: PermissionName) => Boolean(a.archived) && REFUSED_WHEN_ARCHIVED.has(action);

/** A submission (or update) is under way: the app has started it and it hasn't ended in Needs fix. */
const submitting = (a: Applicant) => Boolean(a.submission) && a.stage !== "needs_fix" && a.stage !== "submitted" && a.stage !== "paid" && a.stage !== "approved" && a.stage !== "published";

export function archiveProblem(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return "Send the archive request.";
  const extra = Object.keys(input).filter((k) => k !== "reason");
  if (extra.length) return `Unexpected field: ${extra[0]}.`;
  const { reason } = input as ArchiveRequest;
  if (reason === undefined) return undefined;
  if (typeof reason !== "string") return "The reason should be text.";
  if (reason.trim().length > 120) return "Keep the reason under 120 characters.";
  if (!/^[\p{L}\p{N} .,'()/&:-]*$/u.test(reason)) return "The reason should be letters, numbers and simple punctuation.";
  return undefined;
}

export function archivedRecord(current: Applicant, input: ArchiveRequest, { by, now }: ChangeContext): ArchiveResult {
  const problem = archiveProblem(input);
  if (problem) return { ok: false, message: problem };
  if (current.archived) return { ok: false, message: "It's already archived." };
  if (submitting(current)) return { ok: false, message: "Wait for the submission to finish." };
  const reason = input.reason?.trim();
  return {
    ok: true,
    applicant: { ...current, archived: { at: now, by, ...(reason ? { reason } : {}) }, version: current.version + 1, updatedAt: now, updatedBy: by },
  };
}

export function restoredRecord(current: Applicant, { by, now }: ChangeContext): ArchiveResult {
  if (!current.archived) return { ok: false, message: "It isn't archived." };
  const { archived: _a, ...rest } = current;
  return { ok: true, applicant: { ...rest, version: current.version + 1, updatedAt: now, updatedBy: by } };
}
