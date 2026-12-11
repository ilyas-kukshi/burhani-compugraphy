import type { ApplicantSummary } from "@bc/contracts";
import { checklistItems, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { useCan } from "../../../access/SessionContext";
import { isAvailable, permissionFor } from "./actions";
import styles from "./PreparingChecklist.module.css";

interface Props {
  applicant: ApplicantSummary;
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
}

/** Details / application form / documents, each with its status and the action it needs (spec 0001 rev. 4). */
export function PreparingChecklist({ applicant, desktop, onAction }: Props) {
  const can = useCan();
  return (
    <ul className={styles.list} aria-label="Preparing checklist">
      {checklistItems(applicant).map(({ item, label, done, status, action: offered }) => {
        const action = offered && can(permissionFor(offered.kind), applicant) ? offered : undefined;
        return (
        <li key={item} className={styles.item} data-done={done || undefined}>
          <span className={styles.label}>{label}:</span> <span className={styles.status}>{status}</span>
          {action && " "}
          {action &&
            (isAvailable(action.kind, desktop) ? (
              <Button variant="quiet" className={styles.action} onClick={() => onAction(action.kind, applicant)}>
                {action.label}
              </Button>
            ) : (
              <span className={styles.elsewhere}>{action.label} in the desktop app</span>
            ))}
        </li>
        );
      })}
    </ul>
  );
}
