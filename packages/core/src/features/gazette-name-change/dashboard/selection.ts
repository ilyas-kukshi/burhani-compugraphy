import type { ApplicantSummary } from "@bc/contracts";

/** Only applicants in Ready to submit can be selected for Submit to portal. */
export function isSelectable(applicant: ApplicantSummary): boolean {
  return applicant.stage === "ready_to_submit";
}

export function toggleSelected(selected: ReadonlySet<string>, applicant: ApplicantSummary): Set<string> {
  const next = new Set(selected);
  if (next.has(applicant.id)) next.delete(applicant.id);
  else if (isSelectable(applicant)) next.add(applicant.id);
  return next;
}

/** "Select all ready": every shown applicant that is Ready to submit. */
export function selectAllShown(shown: ApplicantSummary[]): Set<string> {
  return new Set(shown.filter(isSelectable).map((a) => a.id));
}

/**
 * Keeps only selections that are still shown and still Ready to submit.
 * Returns the same set when nothing was dropped.
 */
export function pruneSelection(selected: ReadonlySet<string>, shown: ApplicantSummary[]): ReadonlySet<string> {
  const stillValid = new Set(shown.filter((a) => isSelectable(a) && selected.has(a.id)).map((a) => a.id));
  return stillValid.size === selected.size ? selected : stillValid;
}
