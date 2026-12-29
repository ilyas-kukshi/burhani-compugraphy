import type { Applicant, EarlierApplication } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";
import { formNoLongerMatches } from "../applicant/stages.js";
import { validateDetails } from "../applicant/validate.js";
import { documentProblems, reconcileStage } from "../documents/readiness.js";

/**
 * Filing a new application after a DGPS rejection (spec 0025), from the same row. DGPS never looks at a
 * rejected application again, so it's kept as a record and everything else starts over with the new one.
 * Pure, so the backend and the sample client agree.
 */
export type FileAgainResult = { ok: true; applicant: Applicant } | { ok: false; message: string };

export const rejectedByDgps = (a: { stage: string; dgps?: { outcome: string } | undefined }): boolean => a.stage === "needs_fix" && a.dgps?.outcome === "rejected";

export interface FileAgainCheck {
  /** What has to be put right first, in plain sentences; empty when it can be filed. */
  problems: string[];
  /** Whether the documents differ from those of the rejected application; "unknown" when that wasn't recorded. */
  documents: "same" | "changed" | "unknown";
}

export function fileAgainCheck(applicant: Applicant): FileAgainCheck {
  const { details, formFingerprint } = applicant;
  const problems: string[] = [];
  const missing = validateDetails(details).missing.length;
  if (missing) problems.push(`${missing} ${missing === 1 ? "detail is" : "details are"} missing. Edit the details.`);
  if (details.source === "generated_form") {
    if (formFingerprint === undefined) problems.push("The application form isn't generated yet. Generate it and get it signed.");
    else if (formNoLongerMatches(applicant, details)) problems.push("The printed form no longer matches the details. Generate it again and get it signed again.");
  }
  problems.push(...(applicant.documents?.report ? documentProblems(applicant) : ["Link the documents folder first, in the desktop app."]));

  const now = applicant.documents?.report?.contents;
  const before = applicant.filedDocuments;
  return { problems, documents: !now || !before ? "unknown" : now === before ? "same" : "changed" };
}

/** Rejected by DGPS → Ready to submit as a new application. The rejected one moves to `earlier`. */
export function filedAgainRecord(current: Applicant, { by, now }: ChangeContext): FileAgainResult {
  if (current.archived) return { ok: false, message: "It's archived; an Owner can restore it." };
  if (!rejectedByDgps(current) || !current.portal || !current.dgps) return { ok: false, message: "Only applications rejected by DGPS can be filed again." };
  const { problems } = fileAgainCheck(current);
  if (problems.length) return { ok: false, message: problems.join(" ") };

  const { applicationId: _a, portal, payment, dgps, batchId, filedDetails, filedDocuments: _d, earlier = [], needsFix: _n, submission: _s, portalUpdate: _u, checklist: _c, movedBack: _m, ...rest } = current;
  const old: EarlierApplication = {
    applicationId: portal.applicationId,
    portal,
    ...(payment ? { payment } : {}),
    rejection: dgps,
    ...(batchId ? { batchId } : {}),
    details: filedDetails ?? current.details,
    filedAgainAt: now,
    filedAgainBy: by,
  };
  return {
    ok: true,
    applicant: reconcileStage({ ...rest, stage: "ready_to_submit", earlier: [...earlier, old], version: current.version + 1, updatedAt: now, updatedBy: by }),
  };
}

/** DGPS's reason without its standard opening, for short lines: "Document not seen properly and readable." */
export function rejectionReason(message: string | undefined): string {
  const short = message?.replace(/^your application (?:is )?(?:in )?rejected (?:due to|by dgps\.?\s*(?:reason\s*:)?)\s*/i, "").trim();
  return short || message || "no reason given";
}
