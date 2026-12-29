import type { SignatureBox, SignatureResult, SlotId } from "./documents.js";

/**
 * What the desktop app shows about a linked folder (spec 0004). Stays on the operator's computer:
 * it's passed between the app's own processes and never sent to the server.
 */
export interface FolderSlot {
  slot: SlotId;
  /** The original file names, pages in order. */
  files: string[];
  /** The copy prepared for the portal, if it could be. */
  prepared?: { type: "jpg" | "pdf"; bytes: number; pages: number; note?: string };
  /** Why it couldn't be prepared. */
  problem?: string;
}

export interface FolderProblem {
  file?: string;
  slot?: SlotId;
  message: string;
}

/** A folder linked on this computer (spec 0021). Like FolderView, never sent to the server. */
export interface LinkedFolder {
  applicantId: string;
  folder: string;
  /** ISO 8601: when it was last read and the result saved; absent until then. */
  checkedAt?: string;
}

export interface FolderView {
  applicantId: string;
  /** The linked folder on this computer. */
  folder: string;
  found: boolean;
  slots: FolderSlot[];
  /** Name problems: unknown names, duplicates, missing pages. */
  problems: FolderProblem[];
  signatures?: {
    scan: string;
    problem?: "no_form" | "wrong_shape" | "faint";
    boxes: Partial<Record<SignatureBox, { result: SignatureResult; ink: number }>>;
  };
  /** One fingerprint of all the documents' contents (spec 0025). */
  contents?: string;
  /** ISO 8601. */
  readAt: string;
}
