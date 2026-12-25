import type { ApplicantSummary } from "@bc/contracts";
import { checklistItems, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { useCan } from "../../../access/SessionContext";
import { useLinkedFolders } from "../documents/adapter";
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
  const linkedHere = useLinkedFolders();
  // Desktop: the server says a folder is linked, but not on this computer (spec 0004).
  const elsewhere = desktop && linkedHere !== undefined && applicant.checklist?.documents.linked === true && !linkedHere.has(applicant.id);
  return (
    <ul className={styles.list} aria-label="Preparing checklist">
      {checklistItems(applicant).map(({ item, label, done, status: given, action: suggested }) => {
        const offered = item === "documents" && elsewhere ? ({ kind: "link_folder", label: "Link here" } as const) : suggested;
        const status = item === "documents" && elsewhere ? "Linked on another computer" : given;
        // Spec 0021: nothing is missing, so the website has nothing to point at the desktop app for.
        const hidden = offered?.kind === "view_documents" && !desktop;
        const action = offered && !hidden && can(permissionFor(offered.kind), applicant) ? offered : undefined;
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
