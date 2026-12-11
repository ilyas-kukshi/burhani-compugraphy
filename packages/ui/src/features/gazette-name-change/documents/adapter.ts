import { createContext, useContext } from "react";
import type { FolderView, SignatureBox, SlotId } from "@bc/contracts";

/**
 * What the screens may ask of the desktop app about local folders (spec 0004). The desktop app passes
 * an implementation; the website has none. Screens never touch files themselves.
 */
export interface DesktopDocuments {
  /** What's in the folder linked on this computer, or undefined if none is linked here. */
  view(applicantId: string): Promise<FolderView | undefined>;
  /** Opens the system folder picker and links the chosen folder; undefined if cancelled. */
  link(applicantId: string): Promise<FolderView | undefined>;
  /** Shows the linked folder in Finder / Explorer. */
  openFolder(applicantId: string): Promise<void>;
  /** Opens the copy prepared for the portal in the system viewer. */
  viewPrepared(applicantId: string, slot: SlotId): Promise<void>;
  /** A signature box cropped from the application-form scan, as a data: URL. */
  signatureImage(applicantId: string, box: SignatureBox): Promise<string | undefined>;
  /** Called with the applicant's id when its folder changes and has been read again. */
  onChange(listener: (applicantId: string) => void): () => void;
  /** Applicants whose folder is linked on this computer. */
  linkedHere(): Promise<string[]>;
}

/** Applicants linked on this computer, for the dashboard's checklist ("Linked on another computer"). */
export const LinkedHereContext = createContext<ReadonlySet<string> | undefined>(undefined);
export const useLinkedHere = () => useContext(LinkedHereContext);
