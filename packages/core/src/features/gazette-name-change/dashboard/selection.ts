import type { ApplicantSummary } from "@bc/contracts";
import { tabOf } from "./tabs.js";

/**
 * Rows can be selected for a batch action: Ready to submit (Submit to portal), Submitted on the portal (Pay,
 * spec 0016), Approved (Approval pages, spec 0027), Published (Gazette pages, spec 0013) and History (make them again, spec 0023). A selection holds one kind at a time.
 */
export type SelectionKind = "ready_to_submit" | "submitted" | "approved" | "published" | "history";
const KINDS: SelectionKind[] = ["ready_to_submit", "submitted", "approved", "published", "history"];

export function isSelectable(applicant: ApplicantSummary): boolean {
  if (applicant.stage === "submitted" || applicant.stage === "approved") return Boolean(applicant.applicationId);
  return applicant.stage === "ready_to_submit" || applicant.stage === "published";
}

/** Ticks or unticks a row. Ticking a row of another kind starts a new selection with it. */
export function toggleSelected(selected: ReadonlySet<string>, applicant: ApplicantSummary, shown: ApplicantSummary[] = []): Set<string> {
  if (selected.has(applicant.id)) {
    const next = new Set(selected);
    next.delete(applicant.id);
    return next;
  }
  if (!isSelectable(applicant)) return new Set(selected);
  const otherKind = shown.some((a) => selected.has(a.id) && tabOf(a) !== tabOf(applicant));
  return new Set(otherKind ? [applicant.id] : [...selected, applicant.id]);
}

/** "Select all": every shown row of the first selectable kind (Ready to submit, then Submitted, Approved, Published, History). */
export function selectAllShown(shown: ApplicantSummary[]): Set<string> {
  const kind = KINDS.find((k) => shown.some((a) => tabOf(a) === k && isSelectable(a)));
  return new Set(shown.filter((a) => tabOf(a) === kind && isSelectable(a)).map((a) => a.id));
}

/** The kind of the current selection, if any. */
export function selectionKind(selected: ReadonlySet<string>, shown: ApplicantSummary[]): SelectionKind | undefined {
  const first = shown.find((a) => selected.has(a.id));
  return first && KINDS.find((k) => k === tabOf(first));
}

/**
 * Keeps only selections that are still shown and still selectable.
 * Returns the same set when nothing was dropped.
 */
export function pruneSelection(selected: ReadonlySet<string>, shown: ApplicantSummary[]): ReadonlySet<string> {
  const stillValid = new Set(shown.filter((a) => isSelectable(a) && selected.has(a.id)).map((a) => a.id));
  return stillValid.size === selected.size ? selected : stillValid;
}
