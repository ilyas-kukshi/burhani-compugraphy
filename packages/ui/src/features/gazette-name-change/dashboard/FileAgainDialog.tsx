import { useEffect, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { Applicant, ApplicantSummary } from "@bc/contracts";
import { fileAgainCheck, formatApplicationId, fullName, rejectionReason } from "@bc/core";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import styles from "./FileAgainDialog.module.css";

interface Props {
  api: ApiClient;
  applicant: ApplicantSummary;
  onCancel: () => void;
  onFiled: (applicant: Applicant) => void;
  /** Desktop, with the folder linked here: the documents page. */
  onViewDocuments?: () => void;
}

/** Spec 0025: confirms filing a new application after a DGPS rejection, or says what isn't in order yet. */
export function FileAgainDialog({ api, applicant, onCancel, onFiled, onViewDocuments }: Props) {
  const [full, setFull] = useState<Applicant | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let live = true;
    api.getApplicant(applicant.id).then(
      (a) => live && setFull(a),
      () => live && setError("Couldn't load the applicant. Close this and try again."),
    );
    return () => {
      live = false;
    };
  }, [api, applicant]);

  const check = full && fileAgainCheck(full);
  const blocked = Boolean(check?.problems.length);
  const same = check?.documents === "same";

  return (
    <Dialog title={`File ${fullName(applicant.newName)} again?`} onClose={onCancel}>
      <p className={styles.text}>
        DGPS rejected application {formatApplicationId(applicant.applicationId ?? "")}: {rejectionReason(applicant.dgps?.message)}
      </p>
      <p className={styles.text}>
        This files a <strong>new application, with a new ID and a new ₹500 fee</strong>. The rejected one is kept on the applicant's page.
      </p>
      {blocked && (
        <div className={styles.warning} role="status">
          <p className={styles.lead}>Put this right first:</p>
          <ul className={styles.list}>
            {check!.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {check && !blocked && check.documents !== "changed" && (
        <p className={styles.warning} role="status">
          {same
            ? "The documents haven't changed since the rejected application. DGPS would probably reject them again."
            : "Check that the documents are fixed before filing again."}
        </p>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        {onViewDocuments && (
          <Button variant="secondary" onClick={onViewDocuments}>
            View documents
          </Button>
        )}
        <Button
          variant="primary"
          disabled={!check || blocked || working}
          onClick={() => {
            setWorking(true);
            setError(undefined);
            api.fileAgain(applicant.id).then(onFiled, (e: unknown) => {
              setWorking(false);
              setError(e instanceof Error && e.message ? e.message : "Couldn't file it again. Try again.");
            });
          }}
        >
          {working ? "Filing…" : same && !blocked ? "File again anyway" : "File again"}
        </Button>
      </div>
    </Dialog>
  );
}
