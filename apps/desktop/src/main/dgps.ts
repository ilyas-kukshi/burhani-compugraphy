import type { ApiClient } from "@bc/api-client";
import type { DgpsCheckRun } from "@bc/contracts";
import { DgpsUnreachable, type DgpsClient } from "./dgpsClient.js";

export interface DgpsDeps {
  api: () => ApiClient | undefined;
  /** DGPS's public status page; a fake in tests. */
  ask: DgpsClient;
  changed: (applicantId: string) => void;
  now?: () => Date;
  pause?: (ms: number) => Promise<void>;
}

/** India's calendar day, for "once a day". */
const indiaDay = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/**
 * Spec 0012: asks DGPS's public status page about every Paid applicant not decided yet, from this
 * computer (DGPS doesn't answer cloud servers), and reports each answer to the backend. Automatically
 * once a day while the app is open; Check status runs it at once.
 */
export class DgpsChecker {
  private running: Promise<DgpsCheckRun> | undefined;

  constructor(private readonly deps: DgpsDeps) {}

  /** Check status: runs now (or joins a run already going). Throws when signed out. */
  check(trigger: DgpsCheckRun["trigger"] = "button"): Promise<DgpsCheckRun> {
    this.running ??= this.run(trigger).finally(() => (this.running = undefined));
    return this.running;
  }

  /** The automatic check: at most once per Indian calendar day, only if someone is due. Never throws. */
  async checkIfDue(): Promise<void> {
    const api = this.deps.api();
    if (!api || this.running) return;
    try {
      const last = await api.lastDgpsCheck();
      const today = indiaDay(this.now());
      if (last?.ok && indiaDay(new Date(last.at)) === today) return;
      if (!(await api.listApplicants()).some(due)) return;
      await this.check("automatic");
    } catch (e) {
      console.error("DGPS check:", e);
    }
  }

  private now() {
    return this.deps.now?.() ?? new Date();
  }

  private async run(trigger: DgpsCheckRun["trigger"]): Promise<DgpsCheckRun> {
    const api = this.deps.api();
    if (!api) throw new Error("Sign in first.");
    const pause = this.deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const run: DgpsCheckRun = { at: this.now().toISOString(), trigger, ok: true, approved: 0, rejected: 0, pending: 0, unreadable: 0, remaining: 0, published: 0 };
    const list = (await api.listApplicants()).filter(due);
    for (const [i, applicant] of list.entries()) {
      if (i > 0) await pause(400); // gentle with DGPS: one at a time
      try {
        const answer = await this.deps.ask(applicant.applicationId!);
        await api.reportDgpsAnswer(applicant.id, answer);
        // An Approved applicant not yet in the gazette is still waiting, not newly approved (spec 0013).
        if (applicant.stage === "approved" && answer.outcome === "approved" && !answer.gazetteBatch) run.pending += 1;
        else run[answer.outcome] += 1;
        if (answer.gazetteBatch) run.published = (run.published ?? 0) + 1;
        this.deps.changed(applicant.id);
      } catch (e) {
        if (!(e instanceof DgpsUnreachable)) {
          console.error(`DGPS check for ${applicant.applicationId}:`, e);
          run.unreadable += 1;
          continue;
        }
        run.ok = false;
        run.problem = e.message;
        run.remaining = list.length - i;
        break;
      }
    }
    await api.saveDgpsCheck(run).catch((e: unknown) => console.error("Saving the DGPS check:", e));
    return run;
  }
}

/** Paid (waiting for DGPS's decision) or Approved (waiting for the gazette, spec 0013); the list leaves out archived ones. */
const due = (a: { stage: string; applicationId?: string | undefined }) => (a.stage === "paid" || a.stage === "approved") && Boolean(a.applicationId);
