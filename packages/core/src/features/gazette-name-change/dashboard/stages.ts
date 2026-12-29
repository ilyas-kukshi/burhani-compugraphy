import type { ApplicantSummary, FixAction, PipelineStage, PreparingChecklist, Stage } from "@bc/contracts";

export type NextActionKind =
  | "generate_form"
  | "link_folder"
  | "check_documents"
  /** Spec 0021: the documents page, when nothing is missing. */
  | "view_documents"
  | "submit_to_portal"
  | "pay"
  | "view_receipt"
  /** Spec 0012: DGPS's public status page for this application. */
  | "view_on_dgps"
  /** Spec 0025: a new application after a DGPS rejection. */
  | "file_again"
  | FixAction;

export interface NextAction {
  kind: NextActionKind;
  /** Button text shown to the operator. */
  label: string;
}

const STAGE_ACTIONS: Record<Exclude<PipelineStage, "preparing">, NextAction> = {
  ready_to_submit: { kind: "submit_to_portal", label: "Submit to portal" },
  submitted: { kind: "pay", label: "Pay" },
  paid: { kind: "view_receipt", label: "Receipt" },
  approved: { kind: "view_on_dgps", label: "View on DGPS" },
  published: { kind: "view_on_dgps", label: "View on DGPS" },
};

const FIX_LABELS: Record<FixAction, string> = {
  replace_scan: "Replace scan",
  edit_details: "Edit details",
  choose_village: "Choose village",
  retry_automation: "Retry",
  relink_folder: "Link folder again",
  review: "Review",
  check_portal: "Check portal",
};

/** Human-readable stage names, in the operator's vocabulary. */
export const STAGE_LABELS: Record<Stage, string> = {
  preparing: "Preparing",
  ready_to_submit: "Ready to submit",
  submitted: "Submitted",
  paid: "Paid",
  approved: "Approved",
  published: "Published",
  needs_fix: "Needs fix",
};

export interface ChecklistItem {
  item: "details" | "location" | "form" | "documents";
  label: string;
  done: boolean;
  status: string;
  /** What to do about this item; absent when nothing is needed. */
  action?: NextAction;
}

const EMPTY_CHECKLIST: PreparingChecklist = { detailsMissing: 0, documents: { linked: false, checked: 0, total: 0 } };

/** The Preparing checklist: details, application form (only for forms generated here), documents. */
export function checklistItems(applicant: ApplicantSummary): ChecklistItem[] {
  if (applicant.stage !== "preparing") return [];
  const c = applicant.checklist ?? EMPTY_CHECKLIST;
  const items: ChecklistItem[] = [];

  const detailsDone = c.detailsMissing === 0;
  items.push({
    item: "details",
    label: "Details",
    done: detailsDone,
    status: detailsDone ? "Complete" : `${c.detailsMissing} missing`,
    // Spec 0009: details stay editable in Preparing, so the item always offers it.
    action: { kind: "edit_details", label: detailsDone ? "Edit" : "Edit details" },
  });

  if (c.locationNeeded) {
    items.push({
      item: "location",
      label: "District, taluka, village",
      done: false,
      status: "Needed before submitting",
      action: { kind: "edit_details", label: "Choose" },
    });
  }

  if (c.formGenerated !== undefined) {
    items.push({
      item: "form",
      label: "Application form",
      done: c.formGenerated,
      status: c.formGenerated ? "Generated" : "Not generated",
      action: { kind: "generate_form", label: c.formGenerated ? "Generate again" : "Generate form" },
    });
  }

  const { linked, checked, total } = c.documents;
  const docsDone = linked && total > 0 && checked >= total;
  items.push({
    item: "documents",
    label: "Documents",
    done: docsDone,
    status: linked ? `${checked} of ${total} checked` : "No folder linked",
    ...(docsDone
      ? { action: { kind: "view_documents", label: "View documents" } as NextAction }
      : { action: (linked ? { kind: "check_documents", label: "See what's missing" } : { kind: "link_folder", label: "Link folder" }) as NextAction }),
  });
  return items;
}

/** The one thing the operator should do next for this applicant. */
export function nextAction(applicant: ApplicantSummary): NextAction {
  // Spec 0025: a rejected application can't be revived; a new one is filed.
  if (applicant.stage === "needs_fix" && applicant.dgps?.outcome === "rejected") return { kind: "file_again", label: "File again" };
  if (applicant.stage === "needs_fix") {
    // A needs_fix applicant without details falls back to a review.
    const action = applicant.needsFix?.action ?? "review";
    return { kind: action, label: FIX_LABELS[action] };
  }
  if (applicant.stage === "preparing") {
    // The first unfinished checklist item; "Generate again" isn't a next step.
    const pending = checklistItems(applicant).find((i) => !i.done && i.action);
    return pending?.action ?? { kind: "check_documents", label: "See what's missing" };
  }
  return STAGE_ACTIONS[applicant.stage];
}
