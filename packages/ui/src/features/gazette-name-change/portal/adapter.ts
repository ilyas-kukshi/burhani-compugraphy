import type { DgpsCheckRun, InterruptedRun, JournalLine, PayStartResult, PayWindowView, PortalState, RunView } from "@bc/contracts";

/**
 * What the screens can ask of the desktop app about Aaple Sarkar and submitting (spec 0005). The desktop
 * app passes its implementation; the website has none (those parts say "In the desktop app").
 */
export interface DesktopPortal {
  status(): Promise<PortalState>;
  onStatus(listener: (state: PortalState) => void): () => void;
  recheck(): Promise<PortalState>;
  login(): Promise<void>;
  logout(): Promise<void>;
  show(): Promise<void>;
  hide(): Promise<void>;
  submit(batchId: string, applicantIds: string[]): Promise<void>;
  stop(): Promise<void>;
  run(): Promise<RunView | undefined>;
  onRun(listener: (run: RunView | undefined) => void): () => void;
  interrupted(): Promise<InterruptedRun | undefined>;
  continueInterrupted(): Promise<void>;
  dropInterrupted(): Promise<void>;
  journal(applicantId: string): Promise<JournalLine[]>;
  openSaved(applicantId: string): Promise<boolean>;
  openHistory(): Promise<void>;
  refreshLists(): Promise<void>;
  onRefreshProgress(listener: (done: number, total: number) => void): () => void;
  /**
   * Paying (spec 0006), several at once in one window with a tab each (spec 0016). Applicants the portal
   * already shows paid move to Paid and get no tab.
   */
  pay(applicantIds: string[]): Promise<PayStartResult>;
  payment(): Promise<PayWindowView | undefined>;
  onPayment(listener: (view: PayWindowView | undefined) => void): () => void;
  /** Shows that tab; a tab waiting on its summary goes on to the QR. */
  selectPayTab(applicantId: string): Promise<void>;
  /** I've paid / Check again, for that tab. */
  paidCheck(applicantId: string): Promise<void>;
  /** A fresh QR (or Try again) for that tab. */
  newQr(applicantId: string): Promise<void>;
  /** Prints the page shown in that tab. */
  printPayTab(applicantId: string): Promise<void>;
  /** Prints that application's pay slip; returns a problem, if any. */
  printPayReceipt(applicantId: string): Promise<string | undefined>;
  closePayTab(applicantId: string): Promise<void>;
  showPayments(): Promise<void>;
  /** Closes the payment window and all its tabs; unpaid applicants stay Submitted. */
  cancelPayment(): Promise<void>;
  checkPayments(): Promise<{ paid: number; receiptsMissing: number }>;
  /** Of the current application, or an earlier one by its ID (spec 0025). */
  openReceipt(applicantId: string, applicationId?: string): Promise<string | undefined>;
  /** Spec 0012: ask DGPS about every Paid applicant now. */
  checkDgps(): Promise<DgpsCheckRun>;
  /** Spec 0012: DGPS's status page for this application, searched. */
  viewOnDgps(applicationId: string): Promise<void>;
  /**
   * Spec 0013: gazette pages for these Published applicants: asks where to save, downloads each issue once,
   * saves one PDF per applicant and one combined PDF. Undefined when the operator cancels the folder.
   */
  gazettePages(applicants: GazetteRequest[], onProgress: (message: string) => void): Promise<GazettePagesResult | undefined>;
  /**
   * Spec 0027: DGPS's approval page for each applicant: asks where to save, saves one PDF per applicant and
   * one combined PDF, and a copy in each linked folder. Undefined when the operator cancels the folder.
   */
  approvalPages(applicants: ApprovalRequest[], onProgress: (message: string) => void): Promise<ApprovalPagesResult | undefined>;
  /** Spec 0013: opens the folder the pages were saved in. */
  gazetteShow(folder: string): Promise<void>;
}

/** One applicant's gazette pages (spec 0013). */
export interface GazetteRequest {
  id: string;
  applicationId: string;
  registrationNumber: string;
  /** The new name, for the file name. */
  name: string;
  /** Sr. No. as shown, "Gazz-128" (spec 0014): the file name starts with it. */
  serial?: string;
  batch: string;
}

/** One applicant's approval page (spec 0027). */
export type ApprovalRequest = Omit<GazetteRequest, "batch">;

export interface ApprovalPagesResult extends GazettePagesResult {
  /** The combined PDF was wanted but couldn't be saved. */
  combinedFailed?: boolean;
  /** How many have no copy in their own folder: not linked on this computer, or not found. */
  noCopy: number;
}

export interface GazettePagesResult {
  folder: string;
  /** Applicants whose pages were made. */
  made: number;
  /** Their ids, to move them to History (spec 0023). */
  madeIds: string[];
  /** Files saved, the combined one included. */
  files: number;
  /** Applicants not made, with why. */
  problems: { name: string; registrationNumber: string; reason: string }[];
}

/** How the strip names each step. */
export const STEP_LABELS: Record<string, string> = {
  checking: "Checking files",
  open_form: "Opening the form",
  fill: "Filling the form",
  preview: "Checking the preview",
  create: "Creating the application",
  read_id: "Saving the application ID",
  upload: "Uploading documents",
  summary: "Checking the payment summary",
  reopen: "Reopening the application",
  save: "Saving the changes",
  replace: "Replacing documents",
  done: "Done",
  skipped: "Skipped",
  failed: "Stopped",
  paused: "Paused",
};
