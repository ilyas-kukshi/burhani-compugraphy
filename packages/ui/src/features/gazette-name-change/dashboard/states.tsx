import { Button } from "../../../components/Button";
import styles from "./states.module.css";

export function Connecting() {
  return (
    <div className={styles.state} role="status">
      <p className={styles.headline}>Connecting…</p>
      <p className={styles.detail}>The server can take up to a minute to wake up.</p>
    </div>
  );
}

export function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.state} role="alert">
      <p className={styles.headline}>Can't reach the server. Check the connection and try again.</p>
      <Button variant="primary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function NoApplicants({ onNewApplicant }: { onNewApplicant?: () => void }) {
  if (!onNewApplicant) {
    return (
      <div className={styles.state}>
        <p className={styles.headline}>No applicants yet</p>
      </div>
    );
  }
  return (
    <div className={styles.state}>
      <p className={styles.headline}>Add your first applicant</p>
      <p className={styles.detail}>Enter their old and new name, generate the form for them to sign, then link their documents.</p>
      <Button variant="primary" onClick={onNewApplicant}>
        New applicant
      </Button>
    </div>
  );
}
