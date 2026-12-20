import { useEffect, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { Applicant, ApplicantSummary, Location, PortalState } from "@bc/contracts";
import { formatApplicationId, formatSerial, locationComplete } from "@bc/core";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import { LocationPicker, type LocationSource } from "../applicant/LocationPicker";
import { NamePair } from "./NamePair";
import styles from "./SubmitDialog.module.css";

interface Props {
  api: ApiClient;
  applicants: ApplicantSummary[];
  status: PortalState;
  locations: LocationSource;
  onLogin: () => void;
  onCancel: () => void;
  /** Saves locations, creates the batch and starts the run; rejects with a message to show. */
  onSubmit: (applicants: Applicant[], chosen: Record<string, Location>) => Promise<void>;
}

/**
 * Confirmation before submitting (spec 0005): lists the applicants, asks for any missing district /
 * taluka / village inline, and can't be confirmed while Aaple Sarkar isn't ready or the Portal account
 * details are missing.
 */
export function SubmitDialog({ api, applicants, status, locations, onLogin, onCancel, onSubmit }: Props) {
  const [full, setFull] = useState<Applicant[] | undefined>();
  const [accountReady, setAccountReady] = useState<boolean | undefined>();
  const [chosen, setChosen] = useState<Record<string, Location>>({});
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const n = applicants.length;

  useEffect(() => {
    let live = true;
    Promise.all(applicants.map((a) => api.getApplicant(a.id))).then(
      (list) => live && setFull(list),
      () => live && setError("Couldn't load the applicants. Close this and try again."),
    );
    api.getPortalAccount().then(
      (a) => live && setAccountReady(Boolean(a)),
      () => live && setAccountReady(false),
    );
    return () => {
      live = false;
    };
  }, [api, applicants]);

  const missing = (full ?? []).filter((a) => !locationComplete(a.details.location));
  const stillMissing = missing.filter((a) => !locationComplete(chosen[a.id] ?? a.details.location));
  const ready = status === "ready" && accountReady === true && full !== undefined && stillMissing.length === 0;

  return (
    <Dialog title={`Submit ${n} ${n === 1 ? "applicant" : "applicants"} to the portal?`} onClose={onCancel} wide={missing.length > 0}>
      <p className={styles.text}>
        The app fills each application on Aaple Sarkar, uploads its documents and stops at the payment summary. It runs in the
        background; keep the app open until it finishes. Nothing is paid at this step.
      </p>
      {applicants.some((a) => a.updateOnPortal) && (
        <p className={styles.text}>
          Those marked “Update on portal” are changed under their existing application ID, with every document uploaded again; they aren't created
          again.
        </p>
      )}
      <ul className={styles.list}>
        {applicants.map((a) => {
          const needs = missing.find((m) => m.id === a.id);
          return (
            <li key={a.id} className={styles.item}>
              {a.serial !== undefined && <p className={styles.serial}>{formatSerial(a.serial)}</p>}
              <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
              {a.updateOnPortal && a.applicationId && <p className={styles.update}>Update on portal: {formatApplicationId(a.applicationId)}</p>}
              {needs && (
                <div className={styles.location}>
                  <p className={styles.needs}>Choose the district, taluka and village to submit.</p>
                  <LocationPicker source={locations} value={chosen[a.id] ?? needs.details.location} onChange={(l) => setChosen((c) => ({ ...c, [a.id]: l }))} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {status !== "ready" && (
        <div className={styles.warning}>
          <span>{status === "checking" ? "Checking Aaple Sarkar…" : "Aaple Sarkar isn't logged in. Log in first, then submit."}</span>
          {status !== "checking" && <Button onClick={onLogin}>Log in</Button>}
        </div>
      )}
      {accountReady === false && <div className={styles.warning}>Add the portal account details in Settings first.</div>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={!ready || working}
          onClick={() => {
            setWorking(true);
            setError(undefined);
            onSubmit(full!, chosen).catch((e: unknown) => {
              setWorking(false);
              setError(e instanceof Error ? e.message : "Couldn't start submitting. Try again.");
            });
          }}
        >
          {working ? "Starting…" : `Submit ${n} to portal`}
        </Button>
      </div>
    </Dialog>
  );
}
