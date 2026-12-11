import { useSyncExternalStore } from "react";

/** Whether a request is waiting on the free server waking up (set by HttpApiClient's onWaking). */
let waking = false;
const listeners = new Set<() => void>();

export function setWaking(value: boolean) {
  if (value === waking) return;
  waking = value;
  listeners.forEach((l) => l());
}

export function useWaking() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => waking,
  );
}
