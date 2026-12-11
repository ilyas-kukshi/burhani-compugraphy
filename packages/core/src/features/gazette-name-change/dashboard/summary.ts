import { PIPELINE_STAGES, type ApplicantSummary, type Stage } from "@bc/contracts";

/** "all" or a batch ID. */
export type BatchScope = "all" | string;

/** Applicants in the selected batch, or everyone for "all". */
export function inBatch(applicants: ApplicantSummary[], scope: BatchScope): ApplicantSummary[] {
  return scope === "all" ? applicants : applicants.filter((a) => a.batchId === scope);
}

export type StageCounts = Record<Stage, number> & { all: number };

/** How many applicants are in each stage (plus the total). Every stage is present, zero if empty. */
export function countByStage(applicants: ApplicantSummary[]): StageCounts {
  const counts = Object.fromEntries([...PIPELINE_STAGES, "needs_fix"].map((s) => [s, 0])) as Record<Stage, number>;
  for (const a of applicants) counts[a.stage] += 1;
  return { all: applicants.length, ...counts };
}

/** The tab the dashboard opens on: Needs fix if anything is blocked, else the first stage with applicants. */
export function openingStage(counts: StageCounts): Stage {
  if (counts.needs_fix > 0) return "needs_fix";
  return PIPELINE_STAGES.find((stage) => counts[stage] > 0) ?? "details_entered";
}
