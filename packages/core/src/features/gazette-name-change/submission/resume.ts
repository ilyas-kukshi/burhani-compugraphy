import type { Applicant } from "@bc/contracts";

/**
 * How to pick up an applicant (spec 0005, "When something goes wrong"): start again when nothing was
 * created, continue by its ID once one is saved, and ask the operator when the creating click happened
 * but no ID was read. Never "create again".
 */
export type ResumeDecision = "start" | "continue" | "ask";

export function resumeDecision(applicant: Pick<Applicant, "portal" | "submission">): ResumeDecision {
  if (applicant.portal) return "continue";
  if (applicant.submission?.creatingAt) return "ask";
  return "start";
}
