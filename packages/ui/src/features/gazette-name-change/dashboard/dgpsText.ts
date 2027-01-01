import type { ApplicantSummary, DgpsCheckRun, GazetteRef } from "@bc/contracts";
import type { ApprovalPagesResult } from "../portal/adapter";

/** Spec 0012: words for DGPS's decision and checks. Times are shown in India's time. */
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dayKey = (d: Date) => day.format(d);

/** "today, 7:12 am" or "15 Dec, 7:12 am". */
export function whenChecked(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  return `${dayKey(d) === dayKey(now) ? "today" : day.format(d)}, ${time.format(d).toLowerCase()}`;
}

/** The line under the stage on a row: the registration number, or why a Paid one hasn't moved. */
export function dgpsLine(a: Pick<ApplicantSummary, "stage" | "dgps">, now?: Date): string | undefined {
  const d = a.dgps;
  if (!d) return undefined;
  if ((a.stage === "approved" || a.stage === "published") && d.registrationNumber) return d.registrationNumber;
  if (a.stage !== "paid") return undefined;
  if (d.outcome === "pending") return `Not decided yet, checked ${whenChecked(d.checkedAt, now)}`;
  if (d.outcome === "unreadable") return `Couldn't read DGPS's answer, checked ${whenChecked(d.checkedAt, now)}`;
  return undefined;
}

/** What a check found: "1 now in the gazette, 2 approved, 1 rejected, 3 still waiting." */
export function dgpsRunResult(run: DgpsCheckRun): string {
  const published = run.published ?? 0;
  const parts = [
    published && `${published} now in the gazette`,
    run.approved - published && `${run.approved - published} approved`,
    run.rejected && `${run.rejected} rejected`,
    run.pending && `${run.pending} still waiting`,
    run.unreadable && `${run.unreadable} couldn't be read`,
  ].filter(Boolean);
  if (!run.ok) return `${run.problem ?? "Couldn't reach DGPS."} Try again later.${parts.length ? ` Before that: ${parts.join(", ")}.` : ""}`;
  return parts.length ? `${parts.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()) : "Nothing to check: no Paid or Approved applicants.";
}

/** The Paid tab's line about the last check. */
export function lastCheckLine(run: DgpsCheckRun | null, now?: Date): string {
  if (!run) return "DGPS hasn't been checked yet. The desktop app checks once a day.";
  return run.ok ? `DGPS status checked ${whenChecked(run.at, now)}.` : `DGPS didn't answer, ${whenChecked(run.at, now)}.`;
}

/** Spec 0013: "In the gazette: batch 3389, seen 24 Dec." */
export function publishedLine(g: GazetteRef): string {
  return `In the gazette: batch ${g.batch}, seen ${day.format(new Date(g.seenAt))}`;
}

/** "24 Dec", with the year when it isn't this one: History goes back years (spec 0023). */
export function shortDay(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const year = (x: Date) => new Intl.DateTimeFormat("en-IN", { year: "numeric", timeZone: "Asia/Kolkata" }).format(x);
  return year(d) === year(now) ? day.format(d) : `${day.format(d)} ${year(d)}`;
}

/** Spec 0027: "Made approval pages for 3 applicants: 3 files and 1 combined file." and where copies are missing. */
export function approvalSummary(r: ApprovalPagesResult): string {
  if (!r.made) return "No approval pages were made.";
  const s = (n: number) => (n === 1 ? "" : "s");
  const combined = r.files > r.made;
  return [
    `Made approval pages for ${r.made} applicant${s(r.made)}: ${r.made} file${s(r.made)}${combined ? " and 1 combined file" : ""}.`,
    r.combinedFailed && "The combined file couldn't be saved.",
    r.noCopy > 0 && `${r.noCopy} ${r.noCopy === 1 ? "has" : "have"} no folder on this computer, so no copy was saved there.`,
  ]
    .filter(Boolean)
    .join(" ");
}

const FOUR_WEEKS = 28 * 24 * 60 * 60 * 1000;
/** Spec 0013: still Approved four weeks after DGPS approved it. */
export function gazetteOverdue(a: Pick<ApplicantSummary, "stage" | "dgps">, now: Date = new Date()): boolean {
  const at = a.stage === "approved" ? a.dgps?.decidedAt : undefined;
  return Boolean(at) && now.getTime() - new Date(at!).getTime() >= FOUR_WEEKS;
}
