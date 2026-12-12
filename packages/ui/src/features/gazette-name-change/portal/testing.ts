import type { InterruptedRun, JournalLine, PayView, PortalState, RunView } from "@bc/contracts";
import type { DesktopPortal } from "./adapter";

export interface SamplePortal extends DesktopPortal {
  calls: Array<[string, ...unknown[]]>;
  setStatus(state: PortalState): void;
  setRun(run: RunView | undefined): void;
  setPayment(view: PayView | undefined): void;
  receiptProblem: string | undefined;
  checkPaymentsResult: { paid: number; receiptsMissing: number };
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
  let payment: PayView | undefined;
  const payListeners = new Set<(v: PayView | undefined) => void>();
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
    async pay(id) {
      sample.calls.push(["pay", id]);
    },
    payment: async () => payment,
    onPayment(l) {
      payListeners.add(l);
      return () => payListeners.delete(l);
    },
    paidCheck: record("paidCheck"),
    newQr: record("newQr"),
    cancelPayment: record("cancelPayment"),
    async checkPayments() {
      sample.calls.push(["checkPayments"]);
      return sample.checkPaymentsResult;
    },
    async openReceipt(id) {
      sample.calls.push(["openReceipt", id]);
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
