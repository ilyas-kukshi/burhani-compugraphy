import { useState } from "react";
import type { Applicant, EarlierApplication } from "@bc/contracts";
import { formatApplicationId, fullName } from "@bc/core";
import { Button } from "../../../components/Button";
import { CopyNumber } from "../../../components/CopyNumber";
import { shortDay } from "../dashboard/dgpsText";
import styles from "./EarlierApplications.module.css";

interface Props {
  applicant: Applicant;
  onViewOnDgps?: ((earlier: EarlierApplication) => void) | undefined;
  onReceipt?: ((earlier: EarlierApplication) => Promise<string | undefined>) | undefined;
}

/** Spec 0025: the applications DGPS rejected before the current one, newest first. Only a record. */
export function EarlierApplications({ applicant, onViewOnDgps, onReceipt }: Props) {
  const [problem, setProblem] = useState<string | undefined>();
  const earlier = [...(applicant.earlier ?? [])].reverse();
  if (earlier.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="earlier-applications">
      <h2 id="earlier-applications" className={styles.title}>
        Earlier applications
      </h2>
      <ul className={styles.list}>
        {earlier.map((e) => {
          const names = `${fullName(e.details.oldName)} → ${fullName(e.details.newName)}`;
          const changed = names !== `${fullName(applicant.oldName)} → ${fullName(applicant.newName)}`;
          return (
            <li key={e.applicationId} className={styles.item}>
              <p className={styles.id}>
                <CopyNumber value={formatApplicationId(e.applicationId)} label="Earlier application number" />
              </p>
              <p className={styles.reason}>
                Rejected by DGPS {shortDay(e.rejection.decidedAt ?? e.rejection.checkedAt)}: {e.rejection.message ?? "no reason given"}
              </p>
              <p className={styles.meta}>
                {e.payment && `Paid ${e.payment.paidOn}${e.payment.reference ? `, transaction ${e.payment.reference}` : ""}. `}
                Filed again by {e.filedAgainBy.name}, {shortDay(e.filedAgainAt)}.
              </p>
              {changed && <p className={styles.meta}>Filed as {names}</p>}
              <div className={styles.actions}>
                {onViewOnDgps && (
                  <Button variant="quiet" onClick={() => onViewOnDgps(e)}>
                    View on DGPS
                  </Button>
                )}
                {onReceipt && e.payment && (
                  <Button variant="quiet" onClick={() => void onReceipt(e).then(setProblem, () => setProblem("Couldn't open the receipt."))}>
                    Receipt
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p role="alert" className={styles.reason}>
          {problem}
        </p>
      )}
    </section>
  );
}
