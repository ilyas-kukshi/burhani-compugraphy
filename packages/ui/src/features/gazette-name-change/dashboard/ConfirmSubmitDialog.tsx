import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import type { ApplicantSummary } from "@bc/contracts";
import { Button } from "../../../components/Button";
import { NamePair } from "./NamePair";
import styles from "./ConfirmSubmitDialog.module.css";

interface Props {
  applicants: ApplicantSummary[];
  loggedIn: boolean;
  onLogin?: (() => void) | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation before starting the portal automation. Escape or Cancel closes it without submitting. */
export function ConfirmSubmitDialog({ applicants, loggedIn, onLogin, onConfirm, onCancel }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const n = applicants.length;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    return () => previous?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== "Tab") return;
    // Keep keyboard focus inside the dialog while it's open.
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.dialog} onKeyDown={onKeyDown}>
        <h2 id={titleId} className={styles.title}>
          Submit {n} {n === 1 ? "applicant" : "applicants"} to the portal?
        </h2>
        <p className={styles.text}>
          The app will fill each application on Aaple Sarkar and upload its documents. Keep the app open until it finishes.
          Nothing is paid at this step.
        </p>
        <ul className={styles.list}>
          {applicants.map((a) => (
            <li key={a.id}>
              <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
            </li>
          ))}
        </ul>
        {!loggedIn && (
          <div className={styles.warning}>
            <span>Aaple Sarkar isn't logged in. Log in first, then submit.</span>
            {onLogin && <Button onClick={onLogin}>Log in</Button>}
          </div>
        )}
        <div className={styles.buttons}>
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm} disabled={!loggedIn}>
            Submit {n} to portal
          </Button>
        </div>
      </div>
    </div>
  );
}
