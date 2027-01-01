import type { Source } from "@bc/contracts";
import type { BatchScope, ListTab } from "@bc/core";

/** Spec 0023: the gazette issues opened or closed by hand ("history:3390"), or approval days ("approved:2027-01-01", spec 0027), and how many History shows. */
export interface IssuesView {
  toggled: ReadonlyMap<string, boolean>;
  shown: number;
}

/** Spec 0022: where the operator was in the list. Kept in memory only, so closing or signing out forgets it. */
export interface DashboardView {
  stage: ListTab;
  batch: BatchScope;
  source: Source | undefined;
  query: string;
  /** Search every stage rather than the open tab. */
  allStages: boolean;
  scrollY: number;
  issues: IssuesView;
  /** The tab each applicant was last seen in, to say where one went after Save. */
  stages: ReadonlyMap<string, ListTab>;
}
