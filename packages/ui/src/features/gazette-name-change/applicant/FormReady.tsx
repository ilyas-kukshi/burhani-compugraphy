import { useEffect, useMemo, useRef } from "react";
import { Button } from "../../../components/Button";
import styles from "./FormReady.module.css";

interface Props {
  title: string;
  bytes: Uint8Array;
  fileName: string;
  onBack: () => void;
}

/** The generated form: a preview, Download and Print (spec 0002). */
export function FormReady({ title, bytes, fileName, onBack }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const url = useMemo(() => URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" })), [bytes]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const print = () => {
    const win = frame.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    } else {
      window.open(url, "_blank", "noopener");
    }
  };

  return (
    <section aria-labelledby="form-ready-title" className={styles.ready}>
      <div className={styles.bar}>
        <h2 id="form-ready-title" className={styles.title}>
          {title}
        </h2>
        <div className={styles.actions}>
          <a className={styles.download} href={url} download={fileName}>
            Download
          </a>
          <Button variant="primary" onClick={print}>
            Print
          </Button>
          <Button variant="quiet" onClick={onBack}>
            Back to dashboard
          </Button>
        </div>
      </div>
      <p className={styles.next}>Print it, have the applicant check and sign it, then add the signed scan to their documents folder.</p>
      <iframe ref={frame} title="Application form preview" src={url} className={styles.preview} />
    </section>
  );
}
