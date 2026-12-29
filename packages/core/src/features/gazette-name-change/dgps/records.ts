import type { Applicant, PersonRef } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";
import type { DgpsAnswer } from "./status.js";

/** Who the daily check and Check status record as (spec 0012). */
export const DGPS_SYSTEM: PersonRef = { id: "system:dgps", name: "DGPS check" };

/** Paid and not decided yet, or Approved and not yet in the gazette (spec 0013); on the portal, not archived. */
export function dueForDgpsCheck(a: Pick<Applicant, "stage" | "archived" | "portal" | "applicationId">): boolean {
  return (a.stage === "paid" || a.stage === "approved") && !a.archived && Boolean(a.portal?.applicationId ?? a.applicationId);
}

/**
 * Records DGPS's answer (spec 0012). Approved → Approved, with the registration number. Rejected → Needs fix
 * with DGPS's message. Not decided or unreadable: stays where it is; only the check is noted (no new version).
 */
export function dgpsCheckedRecord(current: Applicant, answer: DgpsAnswer, { by, now }: ChangeContext): Applicant {
  const decided = answer.outcome === "approved" || answer.outcome === "rejected";
  const decidedAt = current.dgps?.decidedAt ?? (decided ? now : undefined);
  const { gazetteBatch, ...said } = answer;
  const dgps = { ...said, checkedAt: now, ...(decidedAt ? { decidedAt } : {}) };
  if (answer.outcome === "approved") {
    const { needsFix: _n, ...rest } = current;
    // Spec 0013: printed in the gazette.
    if (gazetteBatch) return { ...rest, stage: "published", dgps, gazette: { batch: gazetteBatch, seenAt: now }, version: current.version + 1, updatedAt: now, updatedBy: by };
    if (current.stage === "approved") return { ...current, dgps };
    return { ...rest, stage: "approved", dgps, version: current.version + 1, updatedAt: now, updatedBy: by };
  }
  // An approval is never undone by a later odd answer: only publication moves an Approved applicant (spec 0013).
  if (current.stage === "approved") return current;
  if (answer.outcome === "rejected") {
    // Spec 0025: submitted before the app remembered the documents, so take them as they are now.
    const filedDocuments = current.filedDocuments ?? current.documents?.report?.contents;
    return {
      ...current,
      ...(filedDocuments ? { filedDocuments } : {}),
      stage: "needs_fix",
      needsFix: { reason: `Rejected by DGPS: ${answer.message ?? "no reason given"}`, action: "review", fromStage: "paid" },
      dgps,
      version: current.version + 1,
      updatedAt: now,
      updatedBy: by,
    };
  }
  return { ...current, dgps };
}

const OUTCOMES = ["approved", "rejected", "pending", "unreadable"];
const REGISTRATION = /^[A-Z]{1,3}-\d{4,}$/;

/** Problems with an answer arriving over the wire; undefined when it looks right. */
export function dgpsAnswerProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Send DGPS's answer.";
  const a = body as Record<string, unknown>;
  for (const key of Object.keys(a)) if (!["outcome", "registrationNumber", "message", "gazetteBatch"].includes(key)) return `Unexpected field "${key}".`;
  if (typeof a.outcome !== "string" || !OUTCOMES.includes(a.outcome)) return "The outcome isn't one DGPS gives.";
  if (a.message !== undefined && typeof a.message !== "string") return "The message should be text.";
  if (typeof a.message === "string" && a.message.length > 500) return "The message is too long.";
  if (a.outcome === "approved" && (typeof a.registrationNumber !== "string" || !REGISTRATION.test(a.registrationNumber))) return "An approval needs the registration number, like M-26516837.";
  if (a.outcome !== "approved" && a.registrationNumber !== undefined) return "Only an approval has a registration number.";
  if (a.outcome === "rejected" && !a.message) return "A rejection needs DGPS's message.";
  if (a.gazetteBatch !== undefined && (a.outcome !== "approved" || typeof a.gazetteBatch !== "string" || !/^\d{1,12}$/.test(a.gazetteBatch))) return "The gazette batch number isn't valid.";
  return undefined;
}

export type DgpsResult = { ok: true; applicant: Applicant } | { ok: false; message: string };

/**
 * Records an answer the desktop app reports. Paid applicants only; once decided (Approved, or rejected into
 * Needs fix) a later report changes nothing.
 */
export function dgpsReportedRecord(current: Applicant, answer: DgpsAnswer, ctx: ChangeContext): DgpsResult {
  // Once Published, or rejected (Needs fix), later reports change nothing; Approved ones are watched (spec 0013).
  if (current.stage === "published" || (current.dgps?.outcome === "rejected" && current.stage !== "paid")) return { ok: true, applicant: current };
  if (!dueForDgpsCheck(current)) return { ok: false, message: "Only Paid applications are checked with DGPS." };
  return { ok: true, applicant: dgpsCheckedRecord(current, answer, ctx) };
}

const COUNTS = ["approved", "rejected", "pending", "unreadable", "remaining"] as const;

/** Problems with a run summary from the desktop app. */
export function dgpsRunProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Send the check's summary.";
  const r = body as Record<string, unknown>;
  for (const key of Object.keys(r)) if (!["at", "trigger", "ok", "problem", "published", ...COUNTS].includes(key)) return `Unexpected field "${key}".`;
  if (typeof r.at !== "string" || Number.isNaN(Date.parse(r.at))) return "The time isn't valid.";
  if (r.trigger !== "automatic" && r.trigger !== "button") return "The trigger isn't valid.";
  if (typeof r.ok !== "boolean") return "ok should be true or false.";
  for (const c of COUNTS) if (!Number.isInteger(r[c]) || (r[c] as number) < 0 || (r[c] as number) > 100_000) return `${c} isn't a count.`;
  if (r.published !== undefined && (!Number.isInteger(r.published) || (r.published as number) < 0 || (r.published as number) > 100_000)) return "published isn't a count.";
  if (r.problem !== undefined && (typeof r.problem !== "string" || r.problem.length > 200)) return "The problem should be a short text.";
  return undefined;
}
