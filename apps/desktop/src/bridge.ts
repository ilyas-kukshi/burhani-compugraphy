import type { FolderView, SignatureBox, SlotId } from "@bc/contracts";

/**
 * The only things the app's screens can ask of the computer (spec 0004), exposed by the preload script
 * as `window.desktop`. Everything else stays in the main process.
 */
export interface DesktopBridge {
  /** The backend's address. */
  backendUrl: string;
  /** The saved sign-in token, if any. */
  token(): Promise<string | undefined>;
  saveToken(token: string | undefined): Promise<void>;
  /** Signs in through the browser; resolves with the new token. */
  signIn(): Promise<string>;
  documents: {
    view(applicantId: string): Promise<FolderView | undefined>;
    link(applicantId: string): Promise<FolderView | undefined>;
    openFolder(applicantId: string): Promise<void>;
    viewPrepared(applicantId: string, slot: SlotId): Promise<void>;
    signatureImage(applicantId: string, box: SignatureBox): Promise<string | undefined>;
    linkedHere(): Promise<string[]>;
    /** Returns a function that stops listening. */
    onChange(listener: (applicantId: string) => void): () => void;
  };
}

export const CHANNELS = {
  backendUrl: "config:backend-url",
  token: "auth:token",
  saveToken: "auth:save-token",
  signIn: "auth:sign-in",
  view: "documents:view",
  link: "documents:link",
  openFolder: "documents:open-folder",
  viewPrepared: "documents:view-prepared",
  signatureImage: "documents:signature-image",
  linkedHere: "documents:linked-here",
  changed: "documents:changed",
} as const;
