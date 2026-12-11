import type { ApplicantSummary } from "@bc/contracts";
import type { AttentionItem, NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { NamePair } from "./NamePair";
import { isAvailable } from "./actions";
import styles from "./NeedsAttention.module.css";

interface Props {
  items: AttentionItem[];
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
}

export function NeedsAttention({ items, desktop, onAction }: Props) {
  return (
    <section aria-labelledby="needs-attention-title" className={styles.section}>
      <h2 id="needs-attention-title" className={styles.title}>
        Needs attention
      </h2>
      {items.length === 0 ? (
        <p className={styles.empty}>Nothing needs fixing.</p>
      ) : (
        <ul className={styles.list}>
          {items.map(({ applicant, reason, action }) => (
            <li key={applicant.id} className={styles.item}>
              <NamePair oldName={applicant.oldName} newName={applicant.newName} />
              <p className={styles.reason}>{reason}</p>
              <div className={styles.action}>
                {isAvailable(action.kind, desktop) ? (
                  <Button onClick={() => onAction(action.kind, applicant)}>{action.label}</Button>
                ) : (
                  <span className={styles.elsewhere}>{action.label} in the desktop app</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
