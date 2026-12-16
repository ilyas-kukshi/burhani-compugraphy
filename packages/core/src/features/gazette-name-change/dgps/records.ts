import type { Applicant, PersonRef } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";
import type { DgpsAnswer } from "./status.js";

/** Who the daily check and Check status record as (spec 0012). */
export const DGPS_SYSTEM: PersonRef = { id: "system:dgps", name: "DGPS check" };

/** Paid, on the portal, not archived, and DGPS hasn't decided yet. */
export function dueForDgpsCheck(a: Pick<Applicant, "stage" | "archived" | "portal" | "applicationId">): boolean {
  return a.stage === "paid" && !a.archived && Boolean(a.portal?.applicationId ?? a.applicationId);
}

/**
 * Records DGPS's answer (spec 0012). Approved → Approved, with the registration number. Rejected → Needs fix
 * with DGPS's message. Not decided or unreadable: stays where it is; only the check is noted (no new version).
 */
export function dgpsCheckedRecord(current: Applicant, answer: DgpsAnswer, { by, now }: ChangeContext): Applicant {
  const dgps = { ...answer, checkedAt: now };
  if (answer.outcome === "approved") {
    const { needsFix: _n, ...rest } = current;
    return { ...rest, stage: "approved", dgps, version: current.version + 1, updatedAt: now, updatedBy: by };
  }
  if (answer.outcome === "rejected") {
    return {
      ...current,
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
