import type { ApplicantSummary, FixAction, PipelineStage, Stage } from "@bc/contracts";

export type NextActionKind =
  | "generate_form"
  | "link_folder"
  | "submit_to_portal"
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
  ready_to_submit: { kind: "submit_to_portal", label: "Submit to portal" },
  submitted: { kind: "pay", label: "Pay" },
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
