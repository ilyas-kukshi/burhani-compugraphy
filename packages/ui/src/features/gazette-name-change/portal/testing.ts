import type { InterruptedRun, JournalLine, PortalState, RunView } from "@bc/contracts";
import type { DesktopPortal } from "./adapter";

export interface SamplePortal extends DesktopPortal {
  calls: Array<[string, ...unknown[]]>;
  setStatus(state: PortalState): void;
  setRun(run: RunView | undefined): void;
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
