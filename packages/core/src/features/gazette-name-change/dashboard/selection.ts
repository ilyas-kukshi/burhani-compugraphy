import type { ApplicantSummary } from "@bc/contracts";

/**
 * Rows can be selected for a batch action: Ready to submit (Submit to portal) and, since spec 0013, Published
 * (Gazette pages). A selection holds one kind at a time.
 */
export function isSelectable(applicant: ApplicantSummary): boolean {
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
  const otherKind = shown.some((a) => selected.has(a.id) && a.stage !== applicant.stage);
  return new Set(otherKind ? [applicant.id] : [...selected, applicant.id]);
}

/** "Select all": every shown row of the first selectable kind (Ready to submit before Published). */
export function selectAllShown(shown: ApplicantSummary[]): Set<string> {
  const kind = shown.some((a) => a.stage === "ready_to_submit") ? "ready_to_submit" : "published";
  return new Set(shown.filter((a) => a.stage === kind).map((a) => a.id));
}

/** The kind of the current selection, if any. */
export function selectionKind(selected: ReadonlySet<string>, shown: ApplicantSummary[]): "ready_to_submit" | "published" | undefined {
  const stage = shown.find((a) => selected.has(a.id))?.stage;
  return stage === "ready_to_submit" || stage === "published" ? stage : undefined;
}

/**
 * Keeps only selections that are still shown and still selectable.
 * Returns the same set when nothing was dropped.
 */
export function pruneSelection(selected: ReadonlySet<string>, shown: ApplicantSummary[]): ReadonlySet<string> {
  const stillValid = new Set(shown.filter((a) => isSelectable(a) && selected.has(a.id)).map((a) => a.id));
  return stillValid.size === selected.size ? selected : stillValid;
}
