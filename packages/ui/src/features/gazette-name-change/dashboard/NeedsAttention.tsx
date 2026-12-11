import { useId } from "react";
import type { ApplicantSummary } from "@bc/contracts";
import type { AttentionItem, NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { NamePair } from "./NamePair";
import { isAvailable } from "./actions";
import styles from "./NeedsAttention.module.css";

interface Props {
  items: AttentionItem[];
  expanded: boolean;
  onToggle: () => void;
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
}

/** Collapsible list of blocked applicants. Not rendered when nothing needs fixing. */
export function NeedsAttention({ items, expanded, onToggle, desktop, onAction }: Props) {
  const titleId = useId();
  const listId = useId();
  if (items.length === 0) return null;
  const title = items.length === 1 ? "1 applicant needs fixing" : `${items.length} applicants need fixing`;

  return (
    <section aria-labelledby={titleId} className={styles.section} data-expanded={expanded || undefined}>
      <div className={styles.bar}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <Button variant="quiet" aria-expanded={expanded} aria-controls={listId} onClick={onToggle}>
          {expanded ? "Hide" : "Show"}
        </Button>
      </div>
      {expanded && (
        <ul id={listId} className={styles.list}>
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
