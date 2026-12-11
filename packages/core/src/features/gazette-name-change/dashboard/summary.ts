import { PIPELINE_STAGES, type ApplicantSummary, type Stage } from "@bc/contracts";
import { nextAction, type NextAction } from "./stages.js";

/** "all" or a batch ID. */
export type BatchScope = "all" | string;

/** Applicants in the selected batch, or everyone for "all". */
export function inBatch(applicants: ApplicantSummary[], scope: BatchScope): ApplicantSummary[] {
  return scope === "all" ? applicants : applicants.filter((a) => a.batchId === scope);
}

export type StageCounts = Record<Stage, number> & { all: number };

/** How many applicants are in each stage, plus "all". Every stage is present, zero if empty. */
export function countByStage(applicants: ApplicantSummary[]): StageCounts {
  const counts = Object.fromEntries([...PIPELINE_STAGES, "needs_fix"].map((s) => [s, 0])) as Record<Stage, number>;
  for (const a of applicants) counts[a.stage] += 1;
  return { all: applicants.length, ...counts };
}

export interface AttentionItem {
  applicant: ApplicantSummary;
  reason: string;
  action: NextAction;
}

/** Applicants in "needs_fix", longest-waiting first. */
export function needsAttention(applicants: ApplicantSummary[]): AttentionItem[] {
  return applicants
    .filter((a) => a.stage === "needs_fix")
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map((applicant) => ({
      applicant,
      reason: applicant.needsFix?.reason ?? "Needs a review.",
      action: nextAction(applicant),
    }));
}
