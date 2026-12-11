import { useCallback, useEffect, useState } from "react";
import type { InterruptedRun, PortalState, RunView } from "@bc/contracts";
import type { DesktopPortal } from "./adapter";

export interface PortalView {
  status: PortalState;
  run: RunView | undefined;
  interrupted: InterruptedRun | undefined;
  /** The portal window is showing (Watch). */
  watching: boolean;
  setWatching: (on: boolean) => void;
  dismissRun: () => void;
  forgetInterrupted: () => void;
}

/** Follows the portal window and the current run (desktop only). */
export function usePortal(portal: DesktopPortal | undefined): PortalView | undefined {
  const [status, setStatus] = useState<PortalState>("checking");
  const [run, setRun] = useState<RunView | undefined>();
  const [interrupted, setInterrupted] = useState<InterruptedRun | undefined>();
  const [watching, setWatchingState] = useState(false);

  useEffect(() => {
    if (!portal) return;
    let live = true;
    void portal.status().then((s) => live && setStatus(s));
    void portal.run().then((r) => live && setRun(r));
    void portal.interrupted().then((i) => live && setInterrupted(i));
    const offStatus = portal.onStatus(setStatus);
    const offRun = portal.onRun((r) => {
      setRun(r);
      if (r?.result) setWatchingState(false);
    });
    return () => {
      live = false;
      offStatus();
      offRun();
    };
  }, [portal]);

  const setWatching = useCallback(
    (on: boolean) => {
      setWatchingState(on);
      void (on ? portal?.show() : portal?.hide());
    },
    [portal],
  );

  if (!portal) return undefined;
  return {
    status,
    run,
    interrupted,
    watching,
    setWatching,
    dismissRun: () => setRun(undefined),
    forgetInterrupted: () => setInterrupted(undefined),
  };
}
