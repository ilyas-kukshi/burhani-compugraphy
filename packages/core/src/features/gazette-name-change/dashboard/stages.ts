import type { ApplicantSummary, FixAction, PipelineStage, Stage } from "@bc/contracts";

export type NextActionKind =
  | "generate_form"
  | "link_folder"
  | "run_automation"
  | "review"
  | "pay"
  | "view_receipt"
  | FixAction;

export interface NextAction {
  kind: NextActionKind;
  /** Button text shown to the operator. */
  label: string;
}

const STAGE_ACTIONS: Record<PipelineStage, NextAction> = {
  details_entered: { kind: "generate_form", label: "Generate form" },
  awaiting_documents: { kind: "link_folder", label: "Link folder" },
  ready_to_submit: { kind: "run_automation", label: "Select for run" },
  submitted: { kind: "review", label: "Review" },
  approved: { kind: "pay", label: "Pay" },
  paid: { kind: "view_receipt", label: "Receipt" },
};

const FIX_LABELS: Record<FixAction, string> = {
  replace_scan: "Replace scan",
  edit_details: "Edit details",
  choose_village: "Choose village",
  retry_automation: "Retry",
  relink_folder: "Link folder again",
  review: "Review",
};

/** Human-readable stage names, in the operator's vocabulary. */
export const STAGE_LABELS: Record<Stage, string> = {
  details_entered: "Details entered",
  awaiting_documents: "Awaiting documents",
  ready_to_submit: "Ready to submit",
  submitted: "Submitted",
  approved: "Approved",
  paid: "Paid",
  needs_fix: "Needs fix",
};

/** The one thing the operator should do next for this applicant. */
export function nextAction(applicant: ApplicantSummary): NextAction {
  if (applicant.stage === "needs_fix") {
    // A needs_fix applicant without details falls back to a review.
    const action = applicant.needsFix?.action ?? "review";
    return { kind: action, label: FIX_LABELS[action] };
  }
  return STAGE_ACTIONS[applicant.stage];
}

export class InvalidTransitionError extends Error {
  constructor(from: Stage, to: Stage) {
    super(`Can't move an applicant from "${from}" to "${to}".`);
    this.name = "InvalidTransitionError";
  }
}

function move(applicant: ApplicantSummary, from: Stage, to: Stage, now: string): ApplicantSummary {
  if (applicant.stage !== from) throw new InvalidTransitionError(applicant.stage, to);
  return { ...applicant, stage: to, updatedAt: now };
}

/** Submitted → Approved. Throws InvalidTransitionError from any other stage. */
export function approve(applicant: ApplicantSummary, now: string): ApplicantSummary {
  return move(applicant, "submitted", "approved", now);
}

/** Approved → Submitted. Throws InvalidTransitionError from any other stage. */
export function unapprove(applicant: ApplicantSummary, now: string): ApplicantSummary {
  return move(applicant, "approved", "submitted", now);
}
