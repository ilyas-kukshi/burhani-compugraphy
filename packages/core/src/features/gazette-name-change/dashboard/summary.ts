import type { ApplicantSummary } from "@bc/contracts";
import { LIST_TABS, tabOf, type ListTab } from "./tabs.js";

/** "all" or a batch ID. */
export type BatchScope = "all" | string;

/** Applicants in the selected batch, or everyone for "all". */
export function inBatch(applicants: ApplicantSummary[], scope: BatchScope): ApplicantSummary[] {
  return scope === "all" ? applicants : applicants.filter((a) => a.batchId === scope);
}

export type StageCounts = Record<ListTab, number> & { all: number };

/** How many applicants are in each tab (plus the total). Every tab is present, zero if empty. */
export function countByStage(applicants: ApplicantSummary[]): StageCounts {
  const counts = Object.fromEntries(LIST_TABS.map((t) => [t, 0])) as Record<ListTab, number>;
  for (const a of applicants) counts[tabOf(a)] += 1;
  return { all: applicants.length, ...counts };
}

/** The tab the dashboard opens on: Needs fix if anything is blocked, else the first with applicants (History last). */
export function openingStage(counts: StageCounts): ListTab {
  return LIST_TABS.find((tab) => counts[tab] > 0) ?? "preparing";
}
