import { useEffect, useState } from "react";
import type { ApiClient } from "@bc/api-client";
import type { ApplicantSummary } from "@bc/contracts";
import { formatApplicationId, formatSerial, fullName, STAGE_LABELS } from "@bc/core";
import { Button } from "../../../components/Button";
import styles from "./ArchivedList.module.css";

interface Props {
  api: ApiClient;
  onBack: () => void;
  /** Restored: the dashboard reloads and shows the message. */
  onRestored: (applicant: ApplicantSummary, message: string) => void;
}

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Spec 0011: Owners only. Archived applicants, newest first, each with Restore. */
export function ArchivedList({ api, onBack, onRestored }: Props) {
  const [items, setItems] = useState<ApplicantSummary[] | "loading" | "error">("loading");
  const [note, setNote] = useState<string | undefined>();

  useEffect(() => {
    api.listApplicants({ archived: true }).then(
      (list) => setItems([...list].sort((a, b) => (b.archived?.at ?? "").localeCompare(a.archived?.at ?? ""))),
      () => setItems("error"),
    );
  }, [api]);

  return (
    <section className={styles.page} aria-label="Archived applicants">
      <div className={styles.head}>
        <Button variant="quiet" onClick={onBack}>
          ← Dashboard
        </Button>
        <h2 className={styles.title}>Archived</h2>
      </div>
      <p className={styles.text}>Hidden from the dashboard and from searches. Restore puts an applicant back exactly where it was.</p>
      {note && (
        <p role="alert" className={styles.note}>
          {note}
        </p>
      )}
      {items === "loading" ? (
        <p className={styles.text}>Loading…</p>
      ) : items === "error" ? (
        <p className={styles.text}>Couldn't load the archived applicants.</p>
      ) : items.length === 0 ? (
        <p className={styles.text}>Nothing is archived.</p>
      ) : (
        <ul className={styles.list}>
          {items.map((a) => (
            <li key={a.id} className={styles.item}>
              <div className={styles.who}>
                <span className={styles.name}>
                  {a.serial !== undefined && <span className={styles.meta}>{formatSerial(a.serial)} </span>}
                  {fullName(a.newName)}
                </span>
                <span className={styles.meta}>
                  {STAGE_LABELS[a.stage]}
                  {a.applicationId ? `, ${formatApplicationId(a.applicationId)}` : ""}. Archived by {a.archived?.by.name}
                  {a.archived ? `, ${when.format(new Date(a.archived.at))}` : ""}
                  {a.archived?.reason ? `: ${a.archived.reason}` : ""}
                </span>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  setNote(undefined);
                  api.restoreApplicant(a.id).then(
                    () => {
                      setItems((current) => (Array.isArray(current) ? current.filter((x) => x.id !== a.id) : current));
                      onRestored(a, `${fullName(a.newName)} is restored, in ${STAGE_LABELS[a.stage]}.`);
                    },
                    (e: unknown) => setNote(e instanceof Error ? e.message : "Couldn't restore it. Try again."),
                  );
                }}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
