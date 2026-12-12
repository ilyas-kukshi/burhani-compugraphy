import { Button } from "../../components/Button";
import type { UpdatesView } from "./useUpdates";
import styles from "./UpdateNotice.module.css";

/** "Update ready (version 0.1.42) · Restart to update" above every page (spec 0007). */
export function UpdateNotice({ view }: { view: UpdatesView }) {
  if (view.state.status !== "ready") return null;
  return (
    <div className={styles.notice} role="status">
      <span>
        Update ready (version {view.state.version}).{" "}
        {view.waiting ? "Restarts after the submission finishes." : "It goes in when the app restarts."}
      </span>
      {!view.waiting && (
        <Button variant="quiet" onClick={view.restart}>
          Restart to update
        </Button>
      )}
    </div>
  );
}
