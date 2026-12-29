import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { Applicant, ApplicantSummary, Location, PortalState } from "@bc/contracts";
import { formatApplicationId, formatSerial, fullName, locationComplete } from "@bc/core";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import { LocationPicker, type LocationSource } from "../applicant/LocationPicker";
import { useCan } from "../../../access/SessionContext";
import { useLinkedFolders } from "../documents/adapter";
import { DocumentsLine } from "./DocumentsLine";
import { FiledAgainLine, FiledAgainTag } from "./FiledAgain";
import { NamePair } from "./NamePair";
import styles from "./SubmitDialog.module.css";

interface Props {
  api: ApiClient;
  applicants: ApplicantSummary[];
  status: PortalState;
  locations: LocationSource;
  onLogin: () => void;
  onCancel: () => void;
  /** Spec 0021: for an applicant whose folder isn't linked on this computer. */
  onLinkFolder?: (applicantId: string) => Promise<unknown>;
  onLeaveOut: (applicantId: string) => void;
  /** Saves locations, creates the batch and starts the run; rejects with a message to show. */
  onSubmit: (applicants: Applicant[], chosen: Record<string, Location>) => Promise<void>;
}

/**
 * Confirmation before submitting (spec 0005): lists the applicants, asks for any missing district /
 * taluka / village inline, and can't be confirmed while Aaple Sarkar isn't ready or the Portal account
 * details are missing. Spec 0021: nor while a folder isn't linked on this computer; applicants no longer
 * ready disappear from `applicants`, and are never sent.
 */
export function SubmitDialog({ api, applicants, status, locations, onLogin, onCancel, onLinkFolder, onLeaveOut, onSubmit }: Props) {
  const [full, setFull] = useState<Applicant[] | undefined>();
  const [accountReady, setAccountReady] = useState<boolean | undefined>();
  const [chosen, setChosen] = useState<Record<string, Location>>({});
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const can = useCan();
  const folders = useLinkedFolders();
  const opened = useRef(applicants);
  const [leftOut, setLeftOut] = useState<readonly string[]>([]);
  const dropped = opened.current.filter((a) => !leftOut.includes(a.id) && !applicants.some((b) => b.id === a.id));
  const notHere = folders ? applicants.filter((a) => !folders.has(a.id)) : [];
  const n = applicants.length;
  const again = applicants.filter((a) => a.filedAgain).length;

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

  // The loaded records can lag behind the list: only those still on it count.
  const current = (full ?? []).filter((f) => applicants.some((a) => a.id === f.id));
  const missing = current.filter((a) => !locationComplete(a.details.location));
  const stillMissing = missing.filter((a) => !locationComplete(chosen[a.id] ?? a.details.location));
  const ready = status === "ready" && accountReady === true && n > 0 && current.length === n && stillMissing.length === 0 && notHere.length === 0;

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
      {again > 0 && (
        <p className={styles.text}>
          {again === 1
            ? `${n === 1 ? "This one is" : `1 of these ${n} is`} filed again after a DGPS rejection: a new application, with a new ID and a new ₹500 fee.`
            : `${again} of these ${n} are filed again after a DGPS rejection: new applications, each with a new ID and a new ₹500 fee.`}
        </p>
      )}
      {dropped.length > 0 && !working && (
        <div className={styles.warning} role="status">
          No longer ready to submit, so taken off the list: {dropped.map((a) => `${a.serial !== undefined ? `${formatSerial(a.serial)} ` : ""}${fullName(a.newName)}`).join(", ")}.
        </div>
      )}
      {n > 0 && <ul className={styles.list}>
        {applicants.map((a) => {
          const needs = missing.find((m) => m.id === a.id);
          return (
            <li key={a.id} className={styles.item}>
              {a.serial !== undefined && <p className={styles.serial}>{formatSerial(a.serial)}</p>}
              <NamePair oldName={a.oldName} newName={a.newName} labels="hidden" />
              <FiledAgainTag applicant={a} link={false} />
              <FiledAgainLine applicant={a} />
              {a.updateOnPortal && a.applicationId && <p className={styles.update}>Update on portal: {formatApplicationId(a.applicationId)}</p>}
              <DocumentsLine applicant={a} desktop />
              {notHere.includes(a) && (
                <div className={styles.choices}>
                  {onLinkFolder && can("applicants.edit", a) && (
                    <Button
                      onClick={() => {
                        setError(undefined);
                        onLinkFolder(a.id).catch(() => setError("Couldn't link the folder. Try again."));
                      }}
                    >
                      Link here
                    </Button>
                  )}
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setLeftOut((ids) => [...ids, a.id]);
                      onLeaveOut(a.id);
                    }}
                  >
                    Leave out
                  </Button>
                </div>
              )}
              {needs && (
                <div className={styles.location}>
                  <p className={styles.needs}>Choose the district, taluka and village to submit.</p>
                  <LocationPicker source={locations} value={chosen[a.id] ?? needs.details.location} onChange={(l) => setChosen((c) => ({ ...c, [a.id]: l }))} />
                </div>
              )}
            </li>
          );
        })}
      </ul>}
      {notHere.length > 0 && <div className={styles.warning}>Link each folder on this computer, or leave the applicant out, to submit.</div>}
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
            onSubmit(current, chosen).catch((e: unknown) => {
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
