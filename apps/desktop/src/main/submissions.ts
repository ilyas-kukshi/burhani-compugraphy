import type { SummaryLinks } from "./summaryLinks.js";
import { readFile, rm, writeFile } from "node:fs/promises";
import type { ApiClient } from "@bc/api-client";
import { readAllLists, readPaySlip, runBatch, type Prepared, type PreparedFile, type RunResult } from "@bc/automation";
import type { Applicant, InterruptedRun, Place, RunView } from "@bc/contracts";
import { missingPlaceReason, type LocationLevel } from "@bc/core";
import type { FolderKeeper } from "./documents.js";
import type { Journal } from "./journal.js";
import type { LocationsStore } from "./locationsStore.js";
import type { PortalWindow } from "./portalWindow.js";

type RunState = RunView;

const RETRYABLE_FIX = new Set(["retry_automation", "choose_village", "edit_details", "review"]);

/**
 * Runs submissions in the hidden portal window, one applicant at a time (spec 0005), with the prepared
 * files from the linked folders (spec 0004), reporting every event to the server.
 */
export class Submissions {
  private state: RunState | undefined;
  private stop = false;
  private listeners = new Set<(state: RunState | undefined) => void>();

  constructor(
    private readonly deps: {
      api: () => ApiClient | undefined;
      portal: PortalWindow;
      keeper: FolderKeeper;
      journal: Journal;
      locations: LocationsStore;
      runFile: string;
      summaryLinks: SummaryLinks;
      /** Tells the screens an applicant changed. */
      changed: (applicantId: string) => void;
    },
  ) {}

  get current() {
    return this.state;
  }

  onChange(listener: (state: RunState | undefined) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    this.listeners.forEach((l) => l(this.state && { ...this.state }));
  }

  requestStop() {
    if (!this.state || this.state.result) return;
    this.stop = true;
    this.state.stopping = true;
    this.emit();
  }

  async interrupted(): Promise<InterruptedRun | undefined> {
    if (this.state && !this.state.result) return undefined;
    return JSON.parse(await readFile(this.deps.runFile, "utf8").catch(() => "null")) ?? undefined;
  }

  async dropInterrupted() {
    await rm(this.deps.runFile, { force: true });
  }

  /** Starts a run; returns at once (progress arrives through onChange). */
  start(batchId: string, applicantIds: string[], startAt = 0): void {
    if (this.state && !this.state.result) throw new Error("A submission is already running.");
    const api = this.deps.api();
    if (!api) throw new Error("Sign in first.");
    this.stop = false;
    this.state = { batchId, total: applicantIds.length, stopping: false, paused: false };
    this.emit();
    void this.run(api, batchId, applicantIds, startAt);
  }

  private async run(api: ApiClient, batchId: string, all: string[], startAt: number) {
    const { portal, keeper, journal } = this.deps;
    const ids = all.slice(startAt);
    const account = await api.getPortalAccount().catch(() => undefined);
    const names = new Map((await api.listApplicants().catch(() => [])).map((a) => [a.id, `${a.newName.first} ${a.newName.last}`.trim()]));
    const saveRun = (reached: number) => writeFile(this.deps.runFile, JSON.stringify({ batchId, applicantIds: all, reached: startAt + reached } satisfies InterruptedRun)).catch(() => undefined);
    await saveRun(1);
    portal.busy = true;
    portal.hide();
    let result: RunResult;
    try {
      result = await runBatch(
        portal.page(),
        { batchId, applicantIds: ids, urls: portal.urls, username: account?.username ?? "" },
        {
          prepare: async (id) => this.prepare(api, id, account),
          report: async (id, event) => {
            const saved = await api.reportSubmission(id, event);
            this.deps.changed(id);
            return saved;
          },
          progress: (p) => {
            this.state = { ...this.state!, progress: { ...p, index: p.index + startAt, total: all.length }, name: names.get(p.applicantId) ?? "", paused: Boolean(p.paused) };
            void saveRun(p.index);
            this.emit();
          },
          journal: (entry) => void journal.add(entry),
          waitForLogin: async () => {
            portal.busy = false;
            this.state = { ...this.state!, paused: true };
            this.emit();
            await portal.check();
            await portal.whenReady();
            portal.busy = true;
            this.state = { ...this.state!, paused: false };
            this.emit();
          },
          stopRequested: () => this.stop,
          liveList: (level, parent, options) => void this.liveList(api, level, parent, options),
          summaryLink: (id, url) => this.deps.summaryLinks.set(id, url),
          // Spec 0010: never change an application the portal shows paid; record the payment instead.
          alreadyPaid: async (applicant) => {
            const slip = await readPaySlip(portal.readerPage(), portal.urls, applicant.portal!);
            if (!slip.transactionNo || !slip.paidOn) return false;
            await api.recordPayment(applicant.id, { paidOn: slip.paidOn, reference: slip.transactionNo });
            this.deps.changed(applicant.id);
            return true;
          },
        },
      );
    } catch (e) {
      console.error("Submission run failed:", e);
      result = { submitted: [], failed: [], skipped: [], notStarted: [], stopped: true };
    } finally {
      portal.busy = false;
    }
    await rm(this.deps.runFile, { force: true });
    this.state = { ...this.state!, result };
    this.emit();
  }

  private async prepare(api: ApiClient, id: string, account: Awaited<ReturnType<ApiClient["getPortalAccount"]>>): Promise<Prepared> {
    if (!account) return { ok: false, note: "Add the portal account details in Settings first." };
    // Read the folder again: files changed since the check send it back to Preparing (AC 11).
    const view = await this.deps.keeper.refresh(id);
    const applicant = await api.getApplicant(id);
    const retrying = applicant.stage === "needs_fix" && applicant.needsFix?.fromStage === "ready_to_submit" && (RETRYABLE_FIX.has(applicant.needsFix.action) || applicant.needsFix.action === "check_portal");
    if (applicant.stage !== "ready_to_submit" && !retrying) return { ok: false, note: `Not submitted: it's no longer ready to submit (${applicant.stage.replace(/_/g, " ")}).` };
    if (!view?.found) return { ok: false, note: "Not submitted: its documents folder isn't linked on this computer." };
    const files: PreparedFile[] = [];
    for (const slot of view.slots) {
      const path = this.deps.keeper.preparedPath(id, slot.slot);
      if (path) files.push({ slot: slot.slot, path });
    }
    if (!files.some((f) => f.slot === "photo")) return { ok: false, note: "Not submitted: the prepared photo is missing." };
    return { ok: true, applicant, files, account };
  }

  /** Keeps the saved copy current; applicants using a value that's gone go to Needs fix at once. */
  private async liveList(api: ApiClient, level: LocationLevel, parentId: string | undefined, options: Place[]) {
    const gone = await this.deps.locations.update(level, parentId, options);
    if (gone.length === 0) return;
    const field = level;
    const waiting = (await api.listApplicants().catch(() => [])).filter((a) => a.stage === "preparing" || a.stage === "ready_to_submit");
    for (const summary of waiting) {
      if (this.state?.progress?.applicantId === summary.id) continue; // the one in progress handles itself
      const applicant: Applicant | undefined = await api.getApplicant(summary.id).catch(() => undefined);
      const place = applicant?.details.location[field];
      const parent = level === "village" ? applicant?.details.location.taluka : level === "taluka" ? applicant?.details.location.district : undefined;
      if (!applicant || !place || !gone.includes(place.id) || (parentId && parent?.id !== parentId)) continue;
      await api.reportSubmission(applicant.id, { type: "location_missing", reason: missingPlaceReason(level, place, parent) }).catch(() => undefined);
      this.deps.changed(applicant.id);
    }
  }

  /** Refresh lists (Settings): every list from the portal; ~3 minutes. */
  async refreshLists(onProgress: (done: number, total: number) => void): Promise<void> {
    const { portal } = this.deps;
    if (this.state && !this.state.result) throw new Error("Wait for the submission to finish.");
    const api = this.deps.api();
    if ((await portal.check()) !== "ready") throw new Error("Log in to Aaple Sarkar first.");
    portal.busy = true;
    try {
      await readAllLists(portal.page(), portal.urls, (level, parent, options) => void (api ? this.liveList(api, level, parent, options) : this.deps.locations.update(level, parent, options)), onProgress);
    } finally {
      portal.busy = false;
    }
  }
}
