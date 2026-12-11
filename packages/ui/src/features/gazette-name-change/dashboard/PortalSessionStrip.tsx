import { Button } from "../../../components/Button";
import styles from "./PortalSessionStrip.module.css";

export interface DesktopState {
  session: { loggedIn: boolean };
  /** Present while an automation run is in progress. */
  run?: { done: number; total: number };
  onLogin?: () => void;
}

/** Desktop only: is the Aaple Sarkar session ready, and how far is the current run. */
export function PortalSessionStrip({ session, run, onLogin }: DesktopState) {
  return (
    <section aria-label="Portal session" className={styles.strip}>
      <span className={styles.status} data-ok={session.loggedIn || undefined}>
        {session.loggedIn ? "Logged in to Aaple Sarkar" : "Not logged in"}
      </span>
      {!session.loggedIn && onLogin && (
        <Button variant="quiet" onClick={onLogin}>
          Log in
        </Button>
      )}
      {run && (
        <span className={styles.run} role="status">
          <span>
            Filling {run.done} of {run.total}
          </span>
          <progress className={styles.progress} max={run.total} value={run.done} aria-hidden="true" />
        </span>
      )}
    </section>
  );
}
