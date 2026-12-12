import { useEffect, useState } from "react";
import type { JournalLine } from "@bc/contracts";
import { Button } from "../../../components/Button";
import { Dialog } from "../../../components/Dialog";
import { STEP_LABELS } from "./adapter";
import styles from "./portal.module.css";

const time = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

interface Props {
  name: string;
  load: () => Promise<JournalLine[]>;
  onClose: () => void;
}

/** What happened on the portal for one applicant, step by step, with a picture where a step failed (spec 0005). */
export function JournalDialog({ name, load, onClose }: Props) {
  const [lines, setLines] = useState<JournalLine[] | undefined>();
  useEffect(() => {
    let live = true;
    load().then(
      (l) => live && setLines(l),
      () => live && setLines([]),
    );
    return () => {
      live = false;
    };
  }, [load]);

  return (
    <Dialog title={`What happened: ${name}`} onClose={onClose} wide>
      {lines === undefined ? (
        <p className={styles.text}>Loading…</p>
      ) : lines.length === 0 ? (
        <p className={styles.text}>Nothing recorded on this computer. Steps are kept for 30 days on the computer that ran them.</p>
      ) : (
        <ol className={styles.steps}>
          {lines.map((l, i) => (
            <li key={i} data-failed={l.step === "failed" || undefined}>
              <span className={styles.when}>{time.format(new Date(l.at))}</span> <span className={styles.what}>{STEP_LABELS[l.step] ?? l.step}</span>
              {l.note && <span className={styles.note}> · {l.note}</span>}
              {l.screenshot && <img className={styles.shot} src={l.screenshot} alt={`The portal window when “${STEP_LABELS[l.step] ?? l.step}” stopped`} />}
            </li>
          ))}
        </ol>
      )}
      <div className={styles.buttons}>
        <Button onClick={onClose}>Close</Button>
      </div>
    </Dialog>
  );
}
