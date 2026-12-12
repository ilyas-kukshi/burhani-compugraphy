import type { Applicant, ApplicantDetails, PreparingChecklist, Stage } from "@bc/contracts";
import { normalizeDetails } from "./normalize.js";
import { isComplete, validateDetails } from "./validate.js";
import { locationComplete } from "../submission/ready.js";

/** Every new applicant starts here, whatever the source and however complete (spec 0002). */
export const STAGE_FOR_NEW_APPLICANT: Stage = "preparing";

/** The Preparing checklist for these details. */
export function checklistFor(details: ApplicantDetails, documents: PreparingChecklist["documents"], formGenerated: boolean): PreparingChecklist {
  return {
    detailsMissing: validateDetails(details).missing.length,
    ...(details.source === "generated_form" ? { formGenerated } : {}),
    ...(locationComplete(details.location) ? {} : { locationNeeded: true }),
    documents,
  };
}

/** The stage after saving an edit (spec 0002, "Stages after saving"). */
export function stageAfterEdit(applicant: Applicant, details: ApplicantDetails): Stage {
  const complete = isComplete(validateDetails(details));
  if (applicant.stage === "needs_fix") {
    const fix = applicant.needsFix;
    if (fix?.action === "edit_details" && complete) return fix.fromStage;
    // A location that disappeared from the portal's lists is fixed by choosing all three again.
    if (fix?.action === "choose_village" && complete && locationComplete(details.location)) return fix.fromStage;
    return "needs_fix";
  }
  if (applicant.stage === "ready_to_submit" && !complete) return "preparing";
  return applicant.stage;
}

/** Identifies what is printed on the form, to detect when a printed form no longer matches. */
export function formFingerprint(details: ApplicantDetails): string {
  const d = normalizeDetails(details);
  return JSON.stringify([d.oldName, d.newName, d.reason, d.address, d.pincode, d.formMobile]);
}

/** True if the form was generated before and a printed field has changed since. */
export function formNoLongerMatches(applicant: Applicant, details: ApplicantDetails): boolean {
  return applicant.formFingerprint !== undefined && applicant.formFingerprint !== formFingerprint(details);
}
