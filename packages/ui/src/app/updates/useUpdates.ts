import { useEffect, useState } from "react";
import type { UpdateState } from "@bc/contracts";
import type { DesktopUpdates } from "./adapter";

export interface UpdatesView {
  version: string | undefined;
  state: UpdateState;
  waiting: boolean;
  check: () => void;
  restart: () => void;
}

/** Follows the app's updates (desktop only). */
export function useUpdates(updates: DesktopUpdates | undefined): UpdatesView | undefined {
  const [version, setVersion] = useState<string>();
  const [state, setState] = useState<UpdateState>({ status: "idle" });
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!updates) return;
    let live = true;
    let heard = false;
    const off = updates.onState((s) => {
      heard = true;
      setState(s);
    });
    void updates.state().then((s) => {
      if (!live) return;
      setVersion(s.version);
      setWaiting(s.waiting);
      if (!heard) setState(s.state); // a change that arrived meanwhile is newer
    });
    return () => {
      live = false;
      off();
    };
  }, [updates]);
  if (!updates) return undefined;
  return {
    version,
    state,
    waiting,
    check: () => void updates.check().then(setState),
    restart: () => void updates.restart().then((r) => setWaiting(r === "waiting")),
  };
}
