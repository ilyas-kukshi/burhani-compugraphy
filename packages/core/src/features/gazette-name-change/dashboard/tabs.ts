import { PIPELINE_STAGES, type ApplicantSummary, type Stage } from "@bc/contracts";
import { STAGE_LABELS } from "./stages.js";

/**
 * The list's tabs: every stage, plus History (spec 0023) for published applicants whose gazette pages are made.
 * History isn't a stage, so desktop apps that aren't updated yet keep working: to them it's Published.
 */
export type ListTab = Stage | "history";

/** Needs fix first: blocked applicants are what the operator should see first. */
export const LIST_TABS: ListTab[] = ["needs_fix", ...PIPELINE_STAGES, "history"];

export const TAB_LABELS: Record<ListTab, string> = { ...STAGE_LABELS, history: "History" };

export function tabOf(a: Pick<ApplicantSummary, "stage" | "gazettePages">): ListTab {
  return a.stage === "published" && a.gazettePages ? "history" : a.stage;
}

export const tabLabel = (a: Pick<ApplicantSummary, "stage" | "gazettePages">) => TAB_LABELS[tabOf(a)];
