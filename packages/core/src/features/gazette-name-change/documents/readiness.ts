import type { Applicant, DocumentReport, PipelineStage } from "@bc/contracts";
import { isComplete, validateDetails } from "../applicant/validate.js";
import { checklistFor, formNoLongerMatches } from "../applicant/stages.js";
import { evaluateDocuments, type DocumentsResult } from "./checks.js";

export const FOLDER_MISSING = "Can't find the documents folder. Link it again.";

const evaluate = (applicant: Applicant, report: DocumentReport): DocumentsResult =>
  evaluateDocuments({
    details: applicant.details,
    report,
    confirmations: applicant.documents?.confirmations ?? [],
    marks: applicant.documents?.signatureMarks ?? [],
    updatingOnPortal: Boolean(applicant.portalUpdate),
  });

const wrongWith = (docs: DocumentsResult): string[] =>
  docs.checks.filter((c) => !c.optional && c.status !== "ok" && c.status !== "confirmed").map((c) => c.message!.replace(" (listed below)", ""));

/** Everything wrong with an applicant's documents as last reported, one sentence each (spec 0025). */
export function documentProblems(applicant: Applicant): string[] {
  const report = applicant.documents?.report;
  if (!report) return [];
  return report.folderFound ? wrongWith(evaluate(applicant, report)) : [FOLDER_MISSING];
}

/** What's wrong with the documents, in a sentence or two; undefined when nothing is (spec 0021). */
function documentsProblem(docs: DocumentsResult): string | undefined {
  const wrong = wrongWith(docs);
  if (wrong.length <= 2) return wrong.join(" ") || undefined;
  return `${wrong[0]} ${wrong.length - 1} more things to sort out.`;
}

/** Keeps the "moved back" note true: today's reason, or no note once the documents are in order. */
function withMovedBack(applicant: Applicant, reason: string | undefined): Applicant {
  if (!applicant.movedBack || applicant.movedBack.reason === reason) return applicant;
  const { movedBack, ...rest } = applicant;
  return reason ? { ...rest, movedBack: { ...movedBack, reason } } : rest;
}

/** After a folder report: notes that it took the applicant out of Ready to submit, and why (spec 0021). */
export function movedBackAfter(before: Applicant, after: Applicant, now: string): Applicant {
  const report = after.documents?.report;
  if (before.stage !== "ready_to_submit" || after.stage === "ready_to_submit" || !report) return after;
  const reason = report.folderFound ? documentsProblem(evaluate(after, report)) : FOLDER_MISSING;
  return reason ? { ...after, movedBack: { reason, at: now } } : after;
}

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
    return withMovedBack({ ...rest, stage: "needs_fix", needsFix: { reason: FOLDER_MISSING, action: "relink_folder", fromStage: stage as PipelineStage } }, FOLDER_MISSING);
  }

  const docs = evaluate(applicant, report);
  const formGenerated = applicant.formFingerprint !== undefined && !formNoLongerMatches(applicant, applicant.details);
  const formOk = applicant.details.source !== "generated_form" || formGenerated;
  const ready = isComplete(validateDetails(applicant.details)) && formOk && docs.complete;
  const { needsFix: _n, checklist: _c, ...rest } = withMovedBack(applicant, documentsProblem(docs));
  if (ready) return { ...rest, stage: "ready_to_submit" };
  return { ...rest, stage: "preparing", checklist: checklistFor(applicant.details, { linked: true, checked: docs.checked, total: docs.total }, formGenerated) };
}
