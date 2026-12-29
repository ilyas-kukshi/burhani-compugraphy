import type { ApplicantSummary } from "@bc/contracts";
import { rejectionReason } from "@bc/core";
import { shortDay } from "./dgpsText";
import styles from "./FiledAgain.module.css";

type Row = Pick<ApplicantSummary, "id" | "stage" | "filedAgain">;

/** Spec 0025: marks an applicant filed again after a DGPS rejection, in every tab. Opens the applicant's page. */
export function FiledAgainTag({ applicant: a, link = true }: { applicant: Row; link?: boolean }) {
  if (!a.filedAgain) return null;
  const text = a.filedAgain.count > 1 ? `Filed again (${a.filedAgain.count})` : "Filed again";
  return link ? (
    <a className={styles.tag} href={`#/applicants/${encodeURIComponent(a.id)}`} title="See the earlier application">
      {text}
    </a>
  ) : (
    <span className={styles.tag}>{text}</span>
  );
}

/** What to keep in mind at this stage: why it was rejected, until it's submitted; then the new fee. */
export function filedAgainLine(a: Row): string | undefined {
  if (!a.filedAgain) return undefined;
  if (a.stage === "preparing" || a.stage === "ready_to_submit") return `Rejected ${shortDay(a.filedAgain.rejectedAt)}: ${rejectionReason(a.filedAgain.reason)}`;
  if (a.stage === "submitted") return "New application: ₹500 to pay.";
  return undefined;
}

export function FiledAgainLine({ applicant }: { applicant: Row }) {
  const line = filedAgainLine(applicant);
  return line ? <p className={styles.line}>{line}</p> : null;
}
