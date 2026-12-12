import type { Applicant, Place, PortalAccountInput, SubmissionEvent } from "@bc/contracts";
import { resumeDecision, submissionOutcome, type LocationLevel, type SubmissionProblem } from "@bc/core";
import type { PortalPage } from "../../page.js";
import { PortalLoggedOut, SubmissionStopped } from "./errors.js";
import type { PortalUrls } from "./portal.js";
import { continueSaved, submitNew, updateSaved, type PreparedFile, type SubmissionStep } from "./submit.js";

/** What the runner needs for one applicant, gathered by the host just before it starts. */
export type Prepared =
  | { ok: true; applicant: Applicant; files: PreparedFile[]; account: PortalAccountInput }
  /** Not submitted this time (e.g. its files changed and it went back to Preparing). */
  | { ok: false; note: string };

export interface RunProgress {
  /** 1-based position in the batch. */
  index: number;
  total: number;
  applicantId: string;
  step: SubmissionStep | "checking" | "done";
  /** Waiting for the operator to log in to Aaple Sarkar again. */
  paused?: boolean;
}

export interface JournalEntry {
  applicantId: string;
  /** ISO 8601. */
  at: string;
  step: SubmissionStep | "checking" | "skipped" | "done" | "failed" | "paused";
  note?: string;
  /** PNG of the portal window when a step failed. */
  screenshot?: Uint8Array;
}

export interface RunHooks {
  prepare(applicantId: string): Promise<Prepared>;
  /** Saves an event on the server; returns the applicant as saved. */
  report(applicantId: string, event: SubmissionEvent): Promise<Applicant>;
  progress(progress: RunProgress): void;
  journal(entry: JournalEntry): void;
  /** Resolves once the operator has logged in again (the strip shows "Log in to continue"). */
  waitForLogin(): Promise<void>;
  /** True once the operator pressed Stop. */
  stopRequested(): boolean;
  liveList?(level: LocationLevel, parentId: string | undefined, options: Place[]): void;
  /**
   * Spec 0010: before updating an application on the portal, whether the portal already shows it paid
   * (the host records the payment). Paid applications are never changed.
   */
  alreadyPaid?(applicant: Applicant): Promise<boolean>;
  /** The payment summary's address once an application reaches it, so Pay can open it directly. */
  summaryLink?(applicationId: string, url: string): void;
  now?(): string;
}

export interface RunInput {
  batchId: string;
  applicantIds: string[];
  urls: PortalUrls;
  /** Aaple Sarkar username, to reopen saved applications. */
  username: string;
}

export interface RunResult {
  submitted: string[];
  failed: string[];
  skipped: string[];
  /** Not started because Stop was pressed. */
  notStarted: string[];
  stopped: boolean;
}

class StopNow extends Error {}

/**
 * Submits applicants one at a time (spec 0005). One applicant's problem never stops the others; an
 * application is never created twice; Stop never cuts between the creating click and saving the ID; an
 * expired login pauses the run until the operator logs in, then it carries on from the same applicant.
 */
export async function runBatch(page: PortalPage, input: RunInput, hooks: RunHooks): Promise<RunResult> {
  const now = hooks.now ?? (() => new Date().toISOString());
  const result: RunResult = { submitted: [], failed: [], skipped: [], notStarted: [], stopped: false };
  const total = input.applicantIds.length;

  for (let i = 0; i < total; i++) {
    const applicantId = input.applicantIds[i]!;
    if (hooks.stopRequested()) {
      result.stopped = true;
      result.notStarted.push(...input.applicantIds.slice(i));
      break;
    }
    const outcome = await runOne(page, input, hooks, applicantId, i + 1, total, now);
    result[outcome].push(applicantId);
    if (outcome === "notStarted") {
      result.stopped = true;
      result.notStarted.push(...input.applicantIds.slice(i + 1));
      break;
    }
  }
  return result;
}

type Outcome = "submitted" | "failed" | "skipped" | "notStarted";

async function runOne(page: PortalPage, input: RunInput, hooks: RunHooks, applicantId: string, index: number, total: number, now: () => string): Promise<Outcome> {
  const note = (step: JournalEntry["step"], text?: string, screenshot?: Uint8Array) =>
    hooks.journal({ applicantId, at: now(), step, ...(text ? { note: text } : {}), ...(screenshot ? { screenshot } : {}) });
  hooks.progress({ index, total, applicantId, step: "checking" });
  note("checking");

  for (;;) {
    const prepared = await hooks.prepare(applicantId);
    if (!prepared.ok) {
      note("skipped", prepared.note);
      return "skipped";
    }
    let applicant = prepared.applicant;
    const decision = resumeDecision(applicant);
    if (decision === "ask") {
      if (applicant.needsFix?.action !== "check_portal") await fail(submissionOutcome({ kind: "created_unknown" }));
      note("skipped", "May have been created on the portal; check before retrying.");
      return "failed";
    }

    // Where this applicant is: decides what Stop and errors mean.
    let creating = false;
    let applicationId = applicant.portal?.applicationId;
    const step = (s: SubmissionStep) => {
      hooks.progress({ index, total, applicantId, step: s });
      note(s);
      if (hooks.stopRequested() && (!creating || applicationId)) throw new StopNow();
    };

    try {
      if (applicant.portalUpdate && applicant.portal) {
        // Spec 0010: update the same application on the portal.
        const portal = applicant.portal;
        applicationId = portal.applicationId;
        if (await hooks.alreadyPaid?.(applicant)) {
          note("skipped", `Already paid on the portal (${portal.applicationId}); it can't be changed.`);
          return "skipped";
        }
        applicant = await hooks.report(applicantId, { type: "started", batchId: input.batchId });
        const districtId = await updateSaved(
          page,
          { applicant, account: prepared.account, files: prepared.files, urls: input.urls, username: input.username, applicationId: portal.applicationId, districtId: portal.districtId },
          { step, ...(hooks.liveList ? { liveList: hooks.liveList } : {}) },
        );
        hooks.summaryLink?.(portal.applicationId, await page.url());
        await hooks.report(applicantId, { type: "submitted", ...(districtId !== portal.districtId ? { districtId } : {}) });
        hooks.progress({ index, total, applicantId, step: "done" });
        note("done", `Updated ${portal.applicationId} on the portal.`);
        return "submitted";
      }
      if (decision === "start") {
        applicant = await hooks.report(applicantId, { type: "started", batchId: input.batchId });
        await submitNew(
          page,
          { applicant, account: prepared.account, files: prepared.files, urls: input.urls },
          {
            step,
            beforeCreate: async () => {
              await hooks.report(applicantId, { type: "creating" });
              creating = true;
            },
            created: async (id, districtId) => {
              applicationId = id;
              await hooks.report(applicantId, { type: "created", applicationId: id, districtId });
            },
            ...(hooks.liveList ? { liveList: hooks.liveList } : {}),
          },
        );
      } else {
        if (applicant.stage !== "ready_to_submit") applicant = await hooks.report(applicantId, { type: "started", batchId: input.batchId });
        const portal = applicant.portal!;
        await continueSaved(
          page,
          { applicant, account: prepared.account, files: prepared.files, urls: input.urls, username: input.username, applicationId: portal.applicationId, districtId: portal.districtId },
          { step },
        );
        applicationId = portal.applicationId;
      }
      if (applicationId) hooks.summaryLink?.(applicationId, await page.url());
      await hooks.report(applicantId, { type: "submitted" });
      hooks.progress({ index, total, applicantId, step: "done" });
      note("done", `Submitted as ${applicationId}.`);
      return "submitted";
    } catch (e) {
      if (e instanceof StopNow) {
        if (applicationId) {
          await fail({ reason: `Stopped after it was created as ${applicationId}. Retry to finish it.`, action: "retry_automation" });
          note("failed", "Stopped by the operator after it was created.");
          return "failed";
        }
        if (decision === "start") await hooks.report(applicantId, { type: "stopped" }).catch(() => undefined);
        note("skipped", "Stopped by the operator before anything was created.");
        return "notStarted";
      }
      if (e instanceof PortalLoggedOut && !(creating && !applicationId)) {
        if (decision === "start" && !creating && !applicationId) await hooks.report(applicantId, { type: "stopped" }).catch(() => undefined);
        hooks.progress({ index, total, applicantId, step: "checking", paused: true });
        note("paused", "The Aaple Sarkar login ended. Waiting for the operator to log in again.");
        await hooks.waitForLogin();
        continue; // same applicant: resume decision is worked out again from what was saved
      }
      const problem: SubmissionProblem =
        e instanceof SubmissionStopped
          ? e.problem
          : creating && !applicationId
            ? { kind: "created_unknown" }
            : applicationId
              ? { kind: "after_create", applicationId, detail: "something unexpected happened on the portal" }
              : { kind: "stopped_before_create", detail: "something unexpected happened on the portal" };
      const finalProblem: SubmissionProblem = problem.kind !== "created_unknown" && creating && !applicationId ? { kind: "created_unknown" } : problem;
      const outcome = submissionOutcome(finalProblem);
      const shot = await page.screenshot().catch(() => undefined);
      await fail(outcome);
      note("failed", `${outcome.reason}${e instanceof SubmissionStopped ? "" : ` (${e instanceof Error ? e.message : String(e)})`}`, shot);
      return "failed";
    }
  }

  async function fail(outcome: { reason: string; action: Extract<SubmissionEvent, { type: "failed" }>["action"] }) {
    await hooks.report(applicantId, { type: "failed", reason: outcome.reason, action: outcome.action }).catch(() => undefined);
  }
}
