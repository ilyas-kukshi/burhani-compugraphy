import type { Applicant, ApplicantSummary } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";

/** Spec 0023: one weekly issue and the applicants printed in it. */
export interface GazetteIssue {
  batch: string;
  /** When the app first saw the issue, for any of them. */
  seenAt: string | undefined;
  applicants: ApplicantSummary[];
}

/** Groups by weekly issue, highest batch number first, each in Sr. No. order. */
export function gazetteIssues(applicants: ApplicantSummary[]): GazetteIssue[] {
  const issues = new Map<string, GazetteIssue>();
  for (const a of applicants) {
    const batch = a.gazette?.batch ?? "";
    const issue = issues.get(batch) ?? { batch, seenAt: undefined, applicants: [] };
    const seen = a.gazette?.seenAt;
    if (seen && (!issue.seenAt || seen < issue.seenAt)) issue.seenAt = seen;
    issue.applicants.push(a);
    issues.set(batch, issue);
  }
  for (const issue of issues.values()) issue.applicants.sort((a, b) => (a.serial ?? Infinity) - (b.serial ?? Infinity) || 0);
  return [...issues.values()].sort((a, b) => Number(b.batch) - Number(a.batch));
}

export type GazettePagesRecord = { ok: true; applicant: Applicant } | { ok: false; message: string };

/** Marks one published applicant's pages as made (again: the date moves), or not made after all. */
export function gazettePagesRecord(current: Applicant, made: boolean, { by, now }: ChangeContext): GazettePagesRecord {
  if (current.stage !== "published") return { ok: false, message: "Only published applicants have gazette pages." };
  const { gazettePages, ...rest } = current;
  if (!made && !gazettePages) return { ok: true, applicant: current };
  return { ok: true, applicant: { ...rest, ...(made ? { gazettePages: { at: now, by } } : {}), version: current.version + 1, updatedAt: now, updatedBy: by } };
}

/** Problems with a request arriving over the wire; undefined when it looks right. */
export function gazettePagesProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Send the applicants.";
  const r = body as Record<string, unknown>;
  for (const key of Object.keys(r)) if (key !== "ids" && key !== "made") return `Unexpected field "${key}".`;
  if (typeof r.made !== "boolean") return "made should be true or false.";
  if (!Array.isArray(r.ids) || r.ids.length === 0 || r.ids.length > 1000 || !r.ids.every((id) => typeof id === "string" && id.length <= 100)) return "Choose the applicants.";
  return undefined;
}
