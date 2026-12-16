import type { DgpsCheckRun, InterruptedRun, JournalLine, PayView, PortalState, RunView } from "@bc/contracts";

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
  /** Paying (spec 0006). */
  pay(applicantId: string): Promise<void>;
  payment(): Promise<PayView | undefined>;
  onPayment(listener: (view: PayView | undefined) => void): () => void;
  paidCheck(): Promise<void>;
  newQr(): Promise<void>;
  cancelPayment(): Promise<void>;
  checkPayments(): Promise<{ paid: number; receiptsMissing: number }>;
  openReceipt(applicantId: string): Promise<string | undefined>;
  /** Spec 0012: ask DGPS about every Paid applicant now. */
  checkDgps(): Promise<DgpsCheckRun>;
  /** Spec 0012: DGPS's status page for this application, searched. */
  viewOnDgps(applicationId: string): Promise<void>;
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
