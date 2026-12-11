import type { ApplicantSummary } from "@bc/contracts";

/**
 * The applicants currently in Needs fix. Remembered as "seen" once Needs attention has been shown,
 * so an applicant that leaves Needs fix and later returns counts as new again.
 */
export function needsFixIds(applicants: ApplicantSummary[]): Set<string> {
  return new Set(applicants.filter((a) => a.stage === "needs_fix").map((a) => a.id));
}

/** Needs attention opens by itself only when a Needs fix applicant hasn't been seen before. */
export function shouldExpandNeedsAttention(applicants: ApplicantSummary[], seen: ReadonlySet<string>): boolean {
  return applicants.some((a) => a.stage === "needs_fix" && !seen.has(a.id));
}
