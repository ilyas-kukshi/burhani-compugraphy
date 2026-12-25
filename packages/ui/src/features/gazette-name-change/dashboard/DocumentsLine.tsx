import type { ReactNode } from "react";
import type { ApplicantSummary } from "@bc/contracts";
import { useLinkedFolders } from "../documents/adapter";
import { checkedAtText, folderName } from "./documentsText";
import styles from "./DocumentsLine.module.css";

interface Props {
  applicant: ApplicantSummary;
  desktop: boolean;
  /** The button for the row. */
  children?: ReactNode;
}

/** Spec 0021: a Ready to submit applicant's documents, on its row and in the Submit window. */
export function DocumentsLine({ applicant, desktop, children }: Props) {
  const folders = useLinkedFolders();
  const folder = folders?.get(applicant.id);
  if (desktop && folders && !folder) {
    return (
      <div className={styles.lines}>
        <p className={styles.elsewhere}>Linked on another computer. Can't be submitted from this one.</p>
        {children}
      </div>
    );
  }
  const count = applicant.documentsReady?.count;
  return (
    <div className={styles.lines}>
      {count !== undefined && (
        <p className={styles.ready}>
          {count} {count === 1 ? "document" : "documents"} ready to upload
        </p>
      )}
      {desktop && folder && (
        <p className={styles.folder} title={folder.folder}>
          <span>{folderName(folder.folder)}</span>
          <span className={styles.when}> · {folder.checkedAt ? `checked ${checkedAtText(folder.checkedAt)}` : "not checked yet"}</span>
        </p>
      )}
      {children}
    </div>
  );
}
