import type { Applicant, ApplicantSummary } from "@bc/contracts";
import type { ChangeContext } from "../applicant/records.js";

/** Spec 0027: the applicants whose approval the app first saw on one day. */
export interface ApprovalDay {
  /** India's calendar day, "2027-01-01"; "" when it wasn't saved. */
  day: string;
  /** The earliest sighting that day, for showing the date. */
  seenAt: string | undefined;
  applicants: ApplicantSummary[];
  /** How many aren't printed yet. */
  left: number;
}

/** India's calendar day of an approval; "" when it isn't known. */
export function approvalDay(a: Pick<ApplicantSummary, "dgps">): string {
  const at = a.dgps?.decidedAt;
  return at ? new Date(Date.parse(at) + 330 * 60_000).toISOString().slice(0, 10) : "";
}

/** Groups by the day the approval was seen, newest first and unknown last, each in Sr. No. order. */
export function approvalDays(applicants: ApplicantSummary[]): ApprovalDay[] {
  const days = new Map<string, ApprovalDay>();
  for (const a of applicants) {
    const day = approvalDay(a);
    const group = days.get(day) ?? { day, seenAt: undefined, applicants: [], left: 0 };
    const at = a.dgps?.decidedAt;
    if (at && (!group.seenAt || at < group.seenAt)) group.seenAt = at;
    group.applicants.push(a);
    if (!a.approvalPage) group.left += 1;
    days.set(day, group);
  }
  for (const d of days.values()) d.applicants.sort((a, b) => (a.serial ?? Infinity) - (b.serial ?? Infinity) || 0);
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

export type ApprovalPageRecord = { ok: true; applicant: Applicant } | { ok: false; message: string };

/** Marks one applicant's approval page as printed (again: the date moves), or not printed after all. */
export function approvalPageRecord(current: Applicant, printed: boolean, { by, now }: ChangeContext): ApprovalPageRecord {
  if (current.stage !== "approved" && current.stage !== "published") return { ok: false, message: "Only applicants approved by DGPS have an approval page." };
  const { approvalPage, ...rest } = current;
  if (!printed && !approvalPage) return { ok: true, applicant: current };
  return { ok: true, applicant: { ...rest, ...(printed ? { approvalPage: { at: now, by } } : {}), version: current.version + 1, updatedAt: now, updatedBy: by } };
}

/** Problems with a request arriving over the wire; undefined when it looks right. */
export function approvalPagesProblem(body: unknown): string | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Send the applicants.";
  const r = body as Record<string, unknown>;
  for (const key of Object.keys(r)) if (key !== "ids" && key !== "printed") return `Unexpected field "${key}".`;
  if (typeof r.printed !== "boolean") return "printed should be true or false.";
  if (!Array.isArray(r.ids) || r.ids.length === 0 || r.ids.length > 1000 || !r.ids.every((id) => typeof id === "string" && id.length <= 100)) return "Choose the applicants.";
  return undefined;
}
