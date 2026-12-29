import { useState } from "react";
import type { ApplicantSummary } from "@bc/contracts";
import { formatSerial, fullName, type NextActionKind } from "@bc/core";
import { Button } from "../../../components/Button";
import { useCan } from "../../../access/SessionContext";
import { useLinkedFolders } from "../documents/adapter";
import styles from "./MovedBackNotice.module.css";

const KEY = "bc.moved-back-dismissed";
const SHOWN = 5;
const keyOf = (a: ApplicantSummary) => `${a.id}|${a.movedBack!.at}|${a.movedBack!.reason}`;

/** Kept until the app (or browser tab) is closed; without storage, until the page is left. */
function readDismissed(): string[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(saved) ? (saved as string[]) : [];
  } catch {
    return [];
  }
}

interface Props {
  applicants: ApplicantSummary[];
  desktop: boolean;
  onAction: (kind: NextActionKind, applicant: ApplicantSummary) => void;
}

/** Spec 0021: applicants a change in their folder took out of Ready to submit, until in order again or dismissed. */
export function MovedBackNotice({ applicants, desktop, onAction }: Props) {
  const can = useCan();
  const folders = useLinkedFolders();
  const [dismissed, setDismissed] = useState(readDismissed);
  const moved = applicants.filter((a) => a.movedBack && (a.stage === "preparing" || a.stage === "needs_fix") && !dismissed.includes(keyOf(a)));
  if (moved.length === 0) return null;

  const dismiss = () => {
    const all = [...dismissed, ...moved.map(keyOf)];
    setDismissed(all);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      // Only this page remembers it then.
    }
  };

  return (
    <div className={styles.notice} role="status">
      <ul className={styles.list}>
        {moved.slice(0, SHOWN).map((a) => (
          <li key={a.id} className={styles.item}>
            <span>
              {a.serial !== undefined && `${formatSerial(a.serial)} `}
              {fullName(a.newName)} moved {a.stage === "preparing" ? "back to Preparing" : "to Needs fix"}: {a.movedBack!.reason}
            </span>
            {desktop && a.stage === "preparing" && folders?.has(a.id) && (
              <Button variant="quiet" onClick={() => onAction("view_documents", a)}>
                View documents
              </Button>
            )}
            {desktop && a.stage === "needs_fix" && can("applicants.edit", a) && (
              <Button variant="quiet" onClick={() => onAction("relink_folder", a)}>
                Link folder again
              </Button>
            )}
          </li>
        ))}
        {moved.length > SHOWN && <li className={styles.item}>And {moved.length - SHOWN} more. Each says why on its row.</li>}
      </ul>
      <Button variant="quiet" onClick={dismiss}>
        Dismiss
      </Button>
    </div>
  );
}
