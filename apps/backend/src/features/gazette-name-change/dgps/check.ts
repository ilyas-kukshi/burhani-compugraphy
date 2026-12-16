import type { DgpsCheckRun } from "@bc/contracts";
import { DGPS_SYSTEM, dgpsCheckedRecord, dueForDgpsCheck } from "@bc/core";
import type { Store } from "../../../store/types.js";
import { DgpsUnreachable, type DgpsClient } from "./client.js";

export interface DgpsCheckDeps {
  store: Store;
  dgps: DgpsClient;
  now: () => string;
  /** ms since epoch, for the deadline; separate so tests can control it. */
  clock?: () => number;
  pause?: (ms: number) => Promise<void>;
}

/**
 * One DGPS check (spec 0012): every due applicant, the longest-unchecked first, one at a time with a short
 * pause; stops at the deadline (the rest wait for the next run) or when DGPS stops answering. Saved as
 * the last run.
 */
export async function runDgpsCheck(
  { store, dgps, now, clock = Date.now, pause = (ms) => new Promise((r) => setTimeout(r, ms)) }: DgpsCheckDeps,
  { trigger, deadline, pauseMs = 400 }: { trigger: DgpsCheckRun["trigger"]; deadline: number; pauseMs?: number },
): Promise<DgpsCheckRun> {
  const run: DgpsCheckRun = { at: now(), trigger, ok: true, approved: 0, rejected: 0, pending: 0, unreadable: 0, remaining: 0 };
  const due = (await store.applicants.list())
    .filter(dueForDgpsCheck)
    .sort((a, b) => (a.dgps?.checkedAt ?? "").localeCompare(b.dgps?.checkedAt ?? ""));
  for (const [i, applicant] of due.entries()) {
    if (!run.ok || clock() >= deadline) {
      run.remaining = due.length - i;
      break;
    }
    if (i > 0) await pause(pauseMs);
    try {
      const answer = await dgps(applicant.portal?.applicationId ?? applicant.applicationId!);
      const current = await store.applicants.byId(applicant.id);
      if (!current || !dueForDgpsCheck(current)) continue; // changed meanwhile
      const next = dgpsCheckedRecord(current, answer, { by: DGPS_SYSTEM, now: now() });
      if (await store.applicants.replaceIfVersion(next, current.version)) run[answer.outcome] += 1;
    } catch (e) {
      if (!(e instanceof DgpsUnreachable)) throw e;
      run.ok = false;
      run.problem = e.message;
      run.remaining = due.length - i;
      break;
    }
  }
  await store.settings.saveDgpsCheck(run);
  return run;
}
