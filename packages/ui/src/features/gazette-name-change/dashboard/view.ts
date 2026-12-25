import type { Source, Stage } from "@bc/contracts";
import type { BatchScope } from "@bc/core";

/** Spec 0022: where the operator was in the list. Kept in memory only, so closing or signing out forgets it. */
export interface DashboardView {
  stage: Stage;
  batch: BatchScope;
  source: Source | undefined;
  query: string;
  /** Search every stage rather than the open tab. */
  allStages: boolean;
  scrollY: number;
  /** The stage each applicant was last seen in, to say where one went after Save. */
  stages: ReadonlyMap<string, Stage>;
}
