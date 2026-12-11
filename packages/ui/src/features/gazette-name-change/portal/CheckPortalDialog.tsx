import { useState } from "react";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import styles from "./portal.module.css";

interface Props {
  name: string;
  onOpenHistory: () => void;
  /** The operator found it on the portal: save its ID, then finish it by that ID. */
  onFound: (applicationId: string) => Promise<void>;
  /** The operator checked: it isn't on the portal, so it may be submitted again. */
  onNotCreated: () => Promise<void>;
  onClose: () => void;
}

/**
 * "May have been created on the portal" (spec 0005): the app never retries this by itself. The operator
 * checks the portal's list, then either enters the ID it got or says it wasn't created.
 */
export function CheckPortalDialog({ name, onOpenHistory, onFound, onNotCreated, onClose }: Props) {
  const [id, setId] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [working, setWorking] = useState(false);
  const digits = id.replace(/\s/g, "");
  const run = (work: () => Promise<void>) => {
    setWorking(true);
    setError(undefined);
    work().then(onClose, (e: unknown) => {
      setWorking(false);
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    });
  };

  return (
    <Dialog title={`Check the portal for ${name}`} onClose={onClose}>
      <p className={styles.text}>
        The app clicked the button that creates the application, but couldn't read an application ID afterwards. Look for this
        applicant in the portal's list of applications before doing anything else, so it isn't created twice.
      </p>
      <div>
        <Button onClick={onOpenHistory}>Open the portal's list</Button>
      </div>
      <label className={styles.field}>
        <span>Application ID, if you found it</span>
        <input className={styles.input} inputMode="numeric" value={id} onChange={(e) => setId(e.target.value)} placeholder="e.g. 2651 4188 2239 6001 2345 67" />
      </label>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant="quiet" disabled={working} onClick={() => run(onNotCreated)}>
          It's not there: submit again
        </Button>
        <Button variant="primary" disabled={working || !/^\d{6,30}$/.test(digits)} onClick={() => run(() => onFound(digits))}>
          Save ID and finish
        </Button>
      </div>
    </Dialog>
  );
}
