import type { DgpsCheckRun, InterruptedRun, JournalLine, PayWindowView, PortalState, RunView } from "@bc/contracts";
import type { ApprovalPagesResult, GazettePagesResult } from "./adapter";
import type { DesktopPortal } from "./adapter";

export interface SamplePortal extends DesktopPortal {
  calls: Array<[string, ...unknown[]]>;
  setStatus(state: PortalState): void;
  setRun(run: RunView | undefined): void;
  setPayment(view: PayWindowView | undefined): void;
  /** What Pay answers (spec 0016). */
  payResult: { opened: number; alreadyPaid: number };
  receiptProblem: string | undefined;
  checkPaymentsResult: { paid: number; receiptsMissing: number };
  /** What Check status answers (spec 0012); a rejection makes it fail with that message. */
  dgpsResult: DgpsCheckRun | Error;
  /** What Gazette pages answers (spec 0013); undefined = the folder was cancelled. */
  gazetteResult: GazettePagesResult | undefined;
  /** What Approval pages answers (spec 0027); undefined = the folder was cancelled. */
  approvalResult: ApprovalPagesResult | undefined;
  journalLines: JournalLine[];
  interruptedRun: InterruptedRun | undefined;
}

/**
 * A stand-in for the desktop app's portal window: for tests and the website's desktop preview. Records
 * every call; status and runs are set by hand.
 */
export function samplePortal(initial: PortalState = "ready"): SamplePortal {
  let status = initial;
  let run: RunView | undefined;
  let payment: PayWindowView | undefined;
  const payListeners = new Set<(v: PayWindowView | undefined) => void>();
  const statusListeners = new Set<(s: PortalState) => void>();
  const runListeners = new Set<(r: RunView | undefined) => void>();
  const record =
    <T>(name: string, result?: T) =>
    async (...args: unknown[]) => {
      sample.calls.push([name, ...args]);
      return result as T;
    };
  const sample: SamplePortal = {
    calls: [],
    journalLines: [],
    interruptedRun: undefined,
    setStatus(s) {
      status = s;
      statusListeners.forEach((l) => l(s));
    },
    setPayment(v) {
      payment = v;
      payListeners.forEach((l) => l(v));
    },
    receiptProblem: undefined,
    checkPaymentsResult: { paid: 0, receiptsMissing: 0 },
    dgpsResult: { at: "2026-12-17T01:35:00.000Z", trigger: "button", ok: true, approved: 0, rejected: 0, pending: 0, unreadable: 0, remaining: 0 },
    async checkDgps() {
      sample.calls.push(["checkDgps"]);
      if (sample.dgpsResult instanceof Error) throw sample.dgpsResult;
      return sample.dgpsResult;
    },
    async viewOnDgps(applicationId) {
      sample.calls.push(["viewOnDgps", applicationId]);
    },
    gazetteResult: { folder: "/Users/sample/Gazette", made: 0, madeIds: [], files: 0, problems: [] },
    async gazettePages(requests, onProgress) {
      sample.calls.push(["gazettePages", requests]);
      onProgress("Downloading issue 1 of 1…");
      return sample.gazetteResult;
    },
    approvalResult: { folder: "/Users/sample/Approvals", made: 0, madeIds: [], files: 0, problems: [], noCopy: 0 },
    async approvalPages(requests, onProgress) {
      sample.calls.push(["approvalPages", requests]);
      onProgress(`Getting approval page 1 of ${requests.length}…`);
      return sample.approvalResult;
    },
    async gazetteShow(folder) {
      sample.calls.push(["gazetteShow", folder]);
    },
    payResult: { opened: 1, alreadyPaid: 0 },
    async pay(ids) {
      sample.calls.push(["pay", ids]);
      return sample.payResult;
    },
    payment: async () => payment,
    onPayment(l) {
      payListeners.add(l);
      return () => payListeners.delete(l);
    },
    selectPayTab: record("selectPayTab"),
    paidCheck: record("paidCheck"),
    newQr: record("newQr"),
    printPayTab: record("printPayTab"),
    printPayReceipt: record<string | undefined>("printPayReceipt"),
    closePayTab: record("closePayTab"),
    showPayments: record("showPayments"),
    cancelPayment: record("cancelPayment"),
    async checkPayments() {
      sample.calls.push(["checkPayments"]);
      return sample.checkPaymentsResult;
    },
    async openReceipt(id, applicationId) {
      sample.calls.push(applicationId ? ["openReceipt", id, applicationId] : ["openReceipt", id]);
      return sample.receiptProblem;
    },
    setRun(r) {
      run = r;
      runListeners.forEach((l) => l(r));
    },
    status: async () => status,
    onStatus(l) {
      statusListeners.add(l);
      return () => statusListeners.delete(l);
    },
    recheck: async () => status,
    login: record("login"),
    logout: record("logout"),
    show: record("show"),
    hide: record("hide"),
    async submit(batchId, ids) {
      sample.calls.push(["submit", batchId, ids]);
    },
    stop: record("stop"),
    run: async () => run,
    onRun(l) {
      runListeners.add(l);
      return () => runListeners.delete(l);
    },
    interrupted: async () => sample.interruptedRun,
    continueInterrupted: record("continueInterrupted"),
    dropInterrupted: record("dropInterrupted"),
    async journal(id) {
      sample.calls.push(["journal", id]);
      return sample.journalLines;
    },
    async openSaved(id) {
      sample.calls.push(["openSaved", id]);
      return true;
    },
    openHistory: record("openHistory"),
    refreshLists: record("refreshLists"),
    onRefreshProgress: () => () => undefined,
  };
  return sample;
}
