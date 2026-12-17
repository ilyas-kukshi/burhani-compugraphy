import { useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { Applicant, ApplicantSummary } from "@bc/contracts";
import { formatApplicationId, fullName } from "@bc/core";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import styles from "./ArchiveDialog.module.css";

interface Props {
  api: ApiClient;
  applicant: Pick<ApplicantSummary, "id" | "newName" | "stage" | "applicationId">;
  onArchived: (applicant: Applicant) => void;
  onCancel: () => void;
}

/** Spec 0011: archive (soft delete) one applicant, with an optional reason. */
export function ArchiveDialog({ api, applicant, onArchived, onCancel }: Props) {
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const name = fullName(applicant.newName);
  const onPortal = applicant.applicationId
    ? applicant.stage === "paid" || applicant.stage === "approved" || applicant.stage === "published"
      ? `Application ${formatApplicationId(applicant.applicationId)} is paid on Aaple Sarkar. Archiving only hides it here; nothing changes on the portal.`
      : `Application ${formatApplicationId(applicant.applicationId)} stays on Aaple Sarkar, unpaid. Archiving only hides it here; nothing changes on the portal.`
    : undefined;

  return (
    <Dialog title={`Archive ${name}?`} onClose={onCancel}>
      <p className={styles.text}>It's hidden from the dashboard and can't be changed or submitted. Nothing is deleted: an Owner can restore it from Archived.</p>
      {onPortal && <p className={styles.portal}>{onPortal}</p>}
      <label className={styles.field}>
        Reason (optional)
        <input className={styles.input} value={reason} maxLength={120} placeholder="For example: duplicate entry" onChange={(e) => setReason(e.target.value)} />
      </label>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
      <div className={styles.buttons}>
        <Button variant="quiet" onClick={onCancel}>
          Keep it
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setProblem(undefined);
            api.archiveApplicant(applicant.id, reason.trim() || undefined).then(onArchived, (e: unknown) => {
              setBusy(false);
              setProblem(e instanceof Error ? e.message : "Couldn't archive it. Try again.");
            });
          }}
        >
          Archive
        </Button>
      </div>
    </Dialog>
  );
}
