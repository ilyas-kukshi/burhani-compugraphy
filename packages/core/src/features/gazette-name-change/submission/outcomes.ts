import type { Place, SubmissionFixAction } from "@bc/contracts";
import { missingPlaceReason, type LocationLevel } from "./liveLists.js";

/** Everything that can stop one applicant's submission (spec 0005, the table). */
export type SubmissionProblem =
  | { kind: "location"; level: LocationLevel; saved: Place; parent?: Place }
  | { kind: "portal_rejected"; message: string }
  | { kind: "stopped_before_create"; detail: string }
  | { kind: "after_create"; applicationId: string; detail: string }
  | { kind: "created_unknown" }
  | { kind: "documents_missing_on_portal"; applicationId: string; found: number; expected: number };

export interface SubmissionOutcome {
  reason: string;
  action: SubmissionFixAction;
}

export function submissionOutcome(problem: SubmissionProblem): SubmissionOutcome {
  switch (problem.kind) {
    case "location":
      return { reason: missingPlaceReason(problem.level, problem.saved, problem.parent), action: "choose_village" };
    case "portal_rejected":
      return { reason: `The portal didn't accept the form: ${problem.message}`, action: "edit_details" };
    case "stopped_before_create":
      return { reason: `Portal filling stopped: ${problem.detail}`, action: "retry_automation" };
    case "after_create":
      return { reason: `Created as ${problem.applicationId}, but ${problem.detail}`, action: "retry_automation" };
    case "created_unknown":
      return { reason: "May have been created on the portal; check before retrying.", action: "check_portal" };
    case "documents_missing_on_portal":
      return {
        reason: `Created as ${problem.applicationId}, but the portal shows ${problem.found} of ${problem.expected} documents. Open it on the portal to add the rest.`,
        action: "review",
      };
  }
}
