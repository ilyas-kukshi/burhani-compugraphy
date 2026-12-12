import type { Applicant, PipelineStage } from "@bc/contracts";
import { isComplete, validateDetails } from "../applicant/validate.js";
import { checklistFor, formNoLongerMatches } from "../applicant/stages.js";
import { evaluateDocuments } from "./checks.js";

export const FOLDER_MISSING = "Can't find the documents folder. Link it again.";

/**
 * Where an applicant with documents belongs (spec 0004, "Stages"): Ready to submit when details,
 * form and documents are all done; back to Preparing when anything isn't; Needs fix while the folder
 * is missing. Applicants past Ready to submit, or in Needs fix for another reason, are left alone.
 */
export function reconcileStage(applicant: Applicant): Applicant {
  const report = applicant.documents?.report;
  if (!report) return applicant;
  const { stage, needsFix } = applicant;
  const managed = stage === "preparing" || stage === "ready_to_submit" || (stage === "needs_fix" && needsFix?.action === "relink_folder");
  if (!managed) return applicant;

  if (!report.folderFound) {
    if (stage === "needs_fix") return applicant;
    const { checklist: _c, ...rest } = applicant;
    return { ...rest, stage: "needs_fix", needsFix: { reason: FOLDER_MISSING, action: "relink_folder", fromStage: stage as PipelineStage } };
  }

  const docs = evaluateDocuments({
    details: applicant.details,
    report,
    confirmations: applicant.documents?.confirmations ?? [],
    marks: applicant.documents?.signatureMarks ?? [],
    updatingOnPortal: Boolean(applicant.portalUpdate),
  });
  const formGenerated = applicant.formFingerprint !== undefined && !formNoLongerMatches(applicant, applicant.details);
  const formOk = applicant.details.source !== "generated_form" || formGenerated;
  const ready = isComplete(validateDetails(applicant.details)) && formOk && docs.complete;
  const { needsFix: _n, checklist: _c, ...rest } = applicant;
  if (ready) return { ...rest, stage: "ready_to_submit" };
  return { ...rest, stage: "preparing", checklist: checklistFor(applicant.details, { linked: true, checked: docs.checked, total: docs.total }, formGenerated) };
}
