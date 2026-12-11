import type { ApplicantSummary, PersonName, Source, Stage } from "@bc/contracts";
import { normalizeApplicationId } from "./applicationId.js";
import type { BatchScope } from "./summary.js";

export interface ApplicantFilter {
  query?: string;
  stage?: Stage | undefined;
  source?: Source | undefined;
  batchId?: BatchScope | undefined;
}

export function fullName(name: PersonName): string {
  return [name.first, name.middle, name.last].filter(Boolean).join(" ");
}

function matchesQuery(applicant: ApplicantSummary, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase().replace(/\s+/g, " ");
  if (!query) return true;
  const names = `${fullName(applicant.oldName)} | ${fullName(applicant.newName)}`.toLowerCase();
  if (names.includes(query)) return true;
  const idQuery = normalizeApplicationId(query);
  return Boolean(applicant.applicationId && idQuery && /^\d+$/.test(idQuery) && applicant.applicationId.includes(idQuery));
}

/** Applies search and filters together (AND). Keeps the input order. */
export function filterApplicants(applicants: ApplicantSummary[], filter: ApplicantFilter): ApplicantSummary[] {
  const { query = "", stage, source, batchId = "all" } = filter;
  return applicants.filter(
    (a) =>
      (stage === undefined || a.stage === stage) &&
      (source === undefined || a.source === source) &&
      (batchId === "all" || a.batchId === batchId) &&
      matchesQuery(a, query),
  );
}

/** Clicking a stage selects it; clicking the selected stage again clears the filter. */
export function toggleStage(current: Stage | undefined, clicked: Stage): Stage | undefined {
  return current === clicked ? undefined : clicked;
}
