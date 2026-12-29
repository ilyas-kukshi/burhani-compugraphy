import type { ApplicantSummary, PersonName, Source } from "@bc/contracts";
import { normalizeApplicationId } from "./applicationId.js";
import { serialFromQuery } from "./serial.js";
import type { BatchScope } from "./summary.js";
import { tabOf, type ListTab } from "./tabs.js";

export interface ApplicantFilter {
  query?: string;
  /** The open tab: a stage, or History. */
  stage?: ListTab | undefined;
  /** Spec 0022: a non-blank search looks across all stages, ignoring the selected one. */
  allStages?: boolean;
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
  // Spec 0014: Sr. No. ("Gazz-128", "128") and registration number ("M-26489296").
  const serial = serialFromQuery(query);
  if (serial !== undefined && applicant.serial === serial) return true;
  const reg = applicant.dgps?.registrationNumber?.toLowerCase();
  if (reg && query.replace(/\s+/g, "").length >= 4 && reg.includes(query.replace(/\s+/g, ""))) return true;
  const idQuery = normalizeApplicationId(query);
  if (!idQuery || !/^\d+$/.test(idQuery)) return false;
  // Spec 0025: earlier, rejected applications find the applicant too.
  return [applicant.applicationId, ...(applicant.filedAgain?.applicationIds ?? [])].some((id) => id?.includes(idQuery));
}

/**
 * Applies search and filters together (AND), keeping the input order.
 * With allStages, a non-blank search ignores the selected stage; a blank one still applies it.
 */
export function filterApplicants(applicants: ApplicantSummary[], filter: ApplicantFilter): ApplicantSummary[] {
  const { query = "", source, batchId = "all" } = filter;
  const stage = filter.allStages && query.trim() ? undefined : filter.stage;
  return applicants.filter(
    (a) =>
      (stage === undefined || tabOf(a) === stage) &&
      (source === undefined || a.source === source) &&
      (batchId === "all" || a.batchId === batchId) &&
      matchesQuery(a, query),
  );
}
