import type { PayStartResult, PayWindowView, UpdateState } from "@bc/contracts";
import type { DgpsCheckRun } from "@bc/contracts";
import type { FolderView, InterruptedRun, JournalLine, LinkedFolder, LiveLists, PortalState, RunView, SignatureBox, SlotId } from "@bc/contracts";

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
    linkedFolders(): Promise<LinkedFolder[]>;
    /** Returns a function that stops listening. */
    onChange(listener: (applicantId: string) => void): () => void;
  };
  /** The app keeping itself up to date (spec 0007). */
  updates: {
    state(): Promise<{ version: string; state: UpdateState; waiting: boolean }>;
    onState(listener: (state: UpdateState) => void): () => void;
    check(): Promise<UpdateState>;
    /** "waiting" while a submission runs: it restarts once that finishes. */
    restart(): Promise<"restarting" | "waiting" | "nothing">;
  };
  /** Aaple Sarkar and submitting (spec 0005). */
  portal: {
    status(): Promise<PortalState>;
    /** Asks the portal again (Try again). */
    recheck(): Promise<PortalState>;
    onStatus(listener: (state: PortalState) => void): () => void;
    /** Shows the portal window on Aaple Sarkar for the operator to log in. */
    login(): Promise<void>;
    logout(): Promise<void>;
    /** Shows the portal window (Watch / Open portal). */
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
    /** Reopens a saved application in the portal window. False if it couldn't be opened. */
    openSaved(applicantId: string): Promise<boolean>;
    /** The portal's list of applications, for checking whether one was created. */
    openHistory(): Promise<void>;
    refreshLists(): Promise<void>;
    onRefreshProgress(listener: (done: number, total: number) => void): () => void;
    liveLists(): Promise<LiveLists>;
    /** Paying (spec 0006); several at once, one tab each, in the payment window (spec 0016). */
    pay(applicantIds: string[]): Promise<PayStartResult>;
    payment(): Promise<PayWindowView | undefined>;
    onPayment(listener: (view: PayWindowView | undefined) => void): () => void;
    selectPayTab(applicantId: string): Promise<void>;
    paidCheck(applicantId: string): Promise<void>;
    newQr(applicantId: string): Promise<void>;
    printPayTab(applicantId: string): Promise<void>;
    printPayReceipt(applicantId: string): Promise<string | undefined>;
    closePayTab(applicantId: string): Promise<void>;
    showPayments(): Promise<void>;
    cancelPayment(): Promise<void>;
    /** The payment window's strip tells the app how tall it is, so the page fits below it. */
    payStripHeight(px: number): void;
    checkPayments(): Promise<{ paid: number; receiptsMissing: number }>;
    /** Opens the receipt; returns a problem to show, if any. */
    openReceipt(applicantId: string, applicationId?: string): Promise<string | undefined>;
    /** Spec 0012: ask DGPS about every Paid applicant now. */
    checkDgps(): Promise<DgpsCheckRun>;
    /** Spec 0012: DGPS's status page for this application, searched. */
    viewOnDgps(applicationId: string): Promise<void>;
    /** Spec 0013: the weekly issue this application was printed in (PDF bytes). */
    gazetteIssue(applicationId: string): Promise<Uint8Array>;
    /** Spec 0013: asks where to save gazette pages; undefined when cancelled. */
    gazetteChooseFolder(): Promise<string | undefined>;
    /** Spec 0013: saves the made PDFs into the chosen folder. */
    gazetteSave(folder: string, files: { name: string; bytes: Uint8Array }[]): Promise<string[]>;
    /** Spec 0013: opens the folder. */
    gazetteShow(folder: string): Promise<void>;
    /** Spec 0027: this application's approval page on DGPS, checked, as a PDF. */
    approvalPage(applicationId: string, registrationNumber: string): Promise<ApprovalPageAnswer>;
    /** Spec 0027: saves into the chosen folder, with a copy in each applicant's linked folder. */
    approvalSave(folder: string, files: ApprovalFile[], combined: { name: string; bytes: Uint8Array } | undefined): Promise<ApprovalSaved>;
  };
}

/** Spec 0027. `stop`: DGPS isn't answering, so asking for the next applicant is pointless. */
export type ApprovalPageAnswer = { ok: true; bytes: Uint8Array } | { ok: false; reason: string; stop: boolean };

export interface ApprovalFile {
  applicantId: string;
  applicationId: string;
  name: string;
  bytes: Uint8Array;
}

export interface ApprovalSaved {
  /** Applicants whose PDF is in the chosen folder. */
  savedIds: string[];
  /** Of those, the ones with no copy in their own folder: not linked on this computer, or not found. */
  noCopyIds: string[];
  /** Whether the combined PDF was saved (false also when there was none to save). */
  combined: boolean;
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
  linkedFolders: "documents:linked-folders",
  changed: "documents:changed",
  updatesState: "updates:state",
  updatesChanged: "updates:changed",
  updatesCheck: "updates:check",
  updatesRestart: "updates:restart",
  portalStatus: "portal:status",
  portalRecheck: "portal:recheck",
  portalStatusChanged: "portal:status-changed",
  portalLogin: "portal:login",
  portalLogout: "portal:logout",
  portalShow: "portal:show",
  portalHide: "portal:hide",
  portalSubmit: "portal:submit",
  portalStop: "portal:stop",
  portalRun: "portal:run",
  portalRunChanged: "portal:run-changed",
  portalInterrupted: "portal:interrupted",
  portalContinue: "portal:continue",
  portalDrop: "portal:drop",
  portalJournal: "portal:journal",
  portalOpenSaved: "portal:open-saved",
  portalHistory: "portal:history",
  portalRefresh: "portal:refresh-lists",
  portalRefreshProgress: "portal:refresh-progress",
  portalLiveLists: "portal:live-lists",
  payStart: "pay:start",
  payState: "pay:state",
  payChanged: "pay:changed",
  payCheck: "pay:check",
  payNewQr: "pay:new-qr",
  payCancel: "pay:cancel",
  paySelect: "pay:select",
  payPrint: "pay:print",
  payPrintReceipt: "pay:print-receipt",
  payCloseTab: "pay:close-tab",
  payShow: "pay:show",
  payStripHeight: "pay:strip-height",
  payCheckAll: "pay:check-all",
  payReceipt: "pay:receipt",
  dgpsCheck: "dgps:check",
  dgpsView: "dgps:view",
  gazetteIssue: "gazette:issue",
  gazetteChooseFolder: "gazette:choose-folder",
  gazetteSave: "gazette:save",
  gazetteShow: "gazette:show",
  approvalPage: "approval:page",
  approvalSave: "approval:save",
} as const;
