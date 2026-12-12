import type { UpdateState } from "@bc/contracts";

/** The desktop app updating itself (spec 0007); the website has none. */
export interface DesktopUpdates {
  state(): Promise<{ version: string; state: UpdateState; waiting: boolean }>;
  onState(listener: (state: UpdateState) => void): () => void;
  check(): Promise<UpdateState>;
  restart(): Promise<"restarting" | "waiting" | "nothing">;
}

/** A stand-in for tests and previews. */
export function sampleUpdates(initial: UpdateState = { status: "latest" }, version = "0.1.41") {
  let state = initial;
  const listeners = new Set<(s: UpdateState) => void>();
  const calls: string[] = [];
  const sample: DesktopUpdates & { calls: string[]; set(s: UpdateState): void; restartAnswer: "restarting" | "waiting" | "nothing" } = {
    calls,
    restartAnswer: "restarting",
    set(s) {
      state = s;
      listeners.forEach((l) => l(s));
    },
    state: async () => ({ version, state, waiting: false }),
    onState(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    async check() {
      calls.push("check");
      return state;
    },
    async restart() {
      calls.push("restart");
      return sample.restartAnswer;
    },
  };
  return sample;
}
