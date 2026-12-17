import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { shell } from "electron";
import type { ApiClient } from "@bc/api-client";
import { backOnPortal, goToQr, PortalLoggedOut, readPaySlip, savePaySlip, type PaySlip, type SavedApplication } from "@bc/automation";
import type { Applicant, ApplicantSummary, PayView } from "@bc/contracts";
import type { FolderKeeper } from "./documents.js";
import type { PortalWindow } from "./portalWindow.js";
import type { SummaryLinks } from "./summaryLinks.js";

const QR_MINUTES = 5;

type Paid = { paidOn: string; transactionNo?: string };
const paidFrom = (slip: PaySlip): Paid | undefined =>
  slip.transactionNo && slip.paidOn ? { paidOn: slip.paidOn, transactionNo: slip.transactionNo } : undefined;
const WATCH_MS = 3000;
const LIST_EVERY_MS = 20_000;

/**
 * Paying (spec 0006): the portal window goes to the UPI QR for one application; the operator pays on
 * their phone; "paid" comes only from Aaple Sarkar's list (read in a second hidden window, so the QR
 * isn't disturbed); the receipt is saved on this computer.
 */
export class Payments {
  private view: PayView | undefined;
  private applicant: Applicant | undefined;
  private saved: SavedApplication | undefined;
  private listeners = new Set<(v: PayView | undefined) => void>();
  private watch: ReturnType<typeof setInterval> | undefined;
  private lastListCheck = 0;
  private checking = false;
  private quietRunning = false;

  constructor(
    private readonly deps: {
      api: () => ApiClient | undefined;
      portal: PortalWindow;
      keeper: FolderKeeper;
      /** The app's own folder for receipts of applicants not linked on this computer. */
      receiptsDir: string;
      /** applicantId → saved receipt path. */
      indexFile: string;
      submissionRunning: () => boolean;
      summaryLinks: SummaryLinks;
      changed: (applicantId: string) => void;
    },
  ) {}

  get current() {
    return this.view;
  }

  onChange(listener: (v: PayView | undefined) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(view: PayView | undefined) {
    this.view = view;
    this.listeners.forEach((l) => l(view && { ...view }));
  }

  /** Changes the view; a field given as undefined is removed. */
  private update(patch: { [K in keyof PayView]?: PayView[K] | undefined }) {
    if (!this.view) return;
    const next: Record<string, unknown> = { ...this.view, ...patch };
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    this.set(next as unknown as PayView);
  }

  private api(): ApiClient {
    const api = this.deps.api();
    if (!api) throw new Error("Sign in first.");
    return api;
  }

  /** Pay on a Submitted row. */
  async pay(applicantId: string): Promise<void> {
    // Pay again (or for someone else) replaces whatever payment was open: nothing is paid until the
    // operator approves on their phone, and an unpaid attempt blocks nothing on the portal.
    if (this.view && this.checking) throw new Error("Checking the portal; try again in a moment.");
    this.stopWatching();
    this.set(undefined);
    if (this.deps.submissionRunning()) throw new Error("Wait for the submission to finish.");
    const api = this.api();
    const applicant = await api.getApplicant(applicantId);
    if (applicant.stage === "paid" || applicant.stage === "approved" || applicant.stage === "published" || applicant.payment) throw new Error("This application is already paid.");
    if (applicant.stage !== "submitted" || !applicant.portal) throw new Error("Only submitted applications can be paid.");
    const account = await api.getPortalAccount();
    if (!account) throw new Error("Add the portal account details in Settings first.");
    this.applicant = applicant;
    this.saved = { username: account.username, applicationId: applicant.portal.applicationId, districtId: applicant.portal.districtId };
    this.set({ applicantId, name: `${applicant.newName.first} ${applicant.newName.last}`.trim(), applicationId: applicant.portal.applicationId, step: "checking", message: "Checking the portal first…" });

    // Never sent to the payment site twice: if the portal already shows it paid, record that.
    try {
      const row = await this.findPaid();
      if (row) return void (await this.finish(row));
    } catch (e) {
      return this.failed(e);
    }
    await this.openQr();
  }

  private async openQr() {
    const { portal } = this.deps;
    this.update({ step: "opening", message: "Opening the payment…" });
    portal.busy = true;
    portal.show();
    try {
      const saved = this.saved!;
      const summaryUrl = this.deps.summaryLinks.get(saved.applicationId);
      this.deps.summaryLinks.note(saved.applicationId, summaryUrl ? "Pay: trying the saved link" : "Pay: no saved link, reopening the form");
      const result = await goToQr(portal.page(), portal.urls, saved, {
        ...(summaryUrl ? { summaryUrl } : {}),
        onSummary: (url) => this.deps.summaryLinks.set(saved.applicationId, url),
        onDirectFailed: (landed, why) => this.deps.summaryLinks.note(saved.applicationId, `saved link refused: landed on ${landed}: ${why}`),
      });
      if (!this.view) return; // cancelled meanwhile
      if (result.step === "qr") this.update({ step: "qr", message: undefined, qrExpiresAt: new Date(Date.now() + QR_MINUTES * 60_000).toISOString() });
      else this.update({ step: "manual", message: `The payment site looked different at “${result.stoppedAt}”. Choose UPI and show the QR in the portal window, then pay.`, qrExpiresAt: undefined });
      this.startWatching();
    } catch (e) {
      this.failed(e);
    }
  }

  /** Show a new QR (the old one expired): a fresh attempt; an unpaid one blocks nothing. */
  async newQr() {
    if (!this.saved) return;
    this.stopWatching();
    await this.openQr();
  }

  /** I've paid: check the portal's list now. */
  async check(): Promise<void> {
    if (!this.saved || this.checking) return;
    this.checking = true;
    const before = this.view?.step;
    this.update({ step: "checking", message: "Checking the portal…" });
    try {
      const row = await this.findPaid();
      if (row) await this.finish(row);
      else this.update({ step: "not_yet", message: "The portal doesn't show this payment yet. It can take a few minutes." });
    } catch (e) {
      if (before) this.update({ step: before === "checking" ? "not_yet" : before });
      this.failed(e);
    } finally {
      this.checking = false;
    }
  }

  /** The operator closed the portal window while paying: keep checking the list, and let them pay again. */
  windowClosed() {
    if (!this.view || !["opening", "qr", "manual"].includes(this.view.step)) return;
    this.deps.portal.busy = false;
    this.update({ step: "not_yet", message: "The portal window was closed. If you paid, press Check again; otherwise press Pay again.", qrExpiresAt: undefined });
  }

  /** Check payments without being asked (portal window closed, every few minutes). Never throws. */
  async checkQuietly(): Promise<void> {
    const paying = this.view && !["paid", "failed"].includes(this.view.step);
    if (this.quietRunning || paying || this.deps.submissionRunning() || this.deps.portal.busy) return;
    this.quietRunning = true;
    try {
      const api = this.deps.api();
      if (!api || !(await api.listApplicants()).some(awaitingPayment)) return;
      await this.checkAll();
    } catch (e) {
      console.error("Payment check failed:", e);
    } finally {
      this.quietRunning = false;
    }
  }

  cancel() {
    this.stopWatching();
    this.set(undefined);
    this.deps.portal.busy = false;
    this.deps.portal.hide();
  }

  /** While the QR shows: notice the window coming back to the portal, and look at the list now and then. */
  private startWatching() {
    this.stopWatching();
    this.watch = setInterval(() => void this.tick(), WATCH_MS);
  }

  private stopWatching() {
    if (this.watch) clearInterval(this.watch);
    this.watch = undefined;
  }

  private async tick() {
    if (!this.view || this.checking || !["qr", "manual", "not_yet"].includes(this.view.step)) return;
    const back = backOnPortal(await this.deps.portal.page().url(), this.deps.portal.urls);
    if (back || Date.now() - this.lastListCheck > LIST_EVERY_MS) {
      this.lastListCheck = Date.now();
      const row = await this.findPaid().catch(() => undefined);
      if (row) await this.finish(row);
      else if (back) this.update({ step: "not_yet", message: "Back on the portal, but it doesn't show this payment yet." });
    }
  }

  /**
   * Paid or not, from the application's own pay slip on the gazette site (fix of 12 Dec 2026): Aaple
   * Sarkar's list shows only the 5 newest applications, so it can't tell about older ones.
   */
  private async findPaid(saved: SavedApplication = this.saved!): Promise<Paid | undefined> {
    return paidFrom(await readPaySlip(this.deps.portal.readerPage(), this.deps.portal.urls, saved));
  }

  private async finish(row: Paid) {
    this.stopWatching();
    const applicant = this.applicant!;
    await this.api().recordPayment(applicant.id, { paidOn: row.paidOn, ...(row.transactionNo ? { reference: row.transactionNo } : {}) });
    this.deps.changed(applicant.id);
    const saved = await this.saveReceipt(applicant).catch(() => undefined);
    this.update({ step: "paid", message: saved ? `Paid on ${row.paidOn}. Receipt saved.` : `Paid on ${row.paidOn}. The receipt couldn't be saved yet: use Receipt on the row.`, qrExpiresAt: undefined });
    this.deps.portal.busy = false;
    this.deps.portal.hide();
  }

  private failed(e: unknown) {
    this.stopWatching();
    this.deps.portal.busy = false;
    if (e instanceof PortalLoggedOut) {
      this.update({ step: "failed", message: "Log in to Aaple Sarkar first, then Pay again." });
      void this.deps.portal.login();
      return;
    }
    this.update({ step: "failed", message: e instanceof Error ? e.message : "Something went wrong; nothing was paid." });
  }

  /**
   * Check payments: every applicant the portal has (Submitted, Needs fix after creation, a change waiting)
   * that its pay slip shows paid moves to Paid, with its receipt.
   */
  async checkAll(): Promise<{ paid: number; receiptsMissing: number }> {
    if (this.deps.submissionRunning()) throw new Error("Wait for the submission to finish.");
    const api = this.api();
    let paid = 0;
    let receiptsMissing = 0;
    for (const summary of (await api.listApplicants()).filter(awaitingPayment)) {
      const applicant = await api.getApplicant(summary.id);
      if (!applicant.portal) continue;
      let row: Paid | undefined;
      try {
        row = await this.findPaid({ username: "", applicationId: applicant.portal.applicationId, districtId: applicant.portal.districtId });
      } catch (e) {
        if (e instanceof PortalLoggedOut) throw e;
        console.error(`Pay slip for ${applicant.portal.applicationId}:`, e);
        continue;
      }
      if (!row) continue;
      const recorded = await api.recordPayment(summary.id, { paidOn: row.paidOn, ...(row.transactionNo ? { reference: row.transactionNo } : {}) });
      paid++;
      this.deps.changed(summary.id);
      if (!(await this.saveReceipt(recorded).catch(() => undefined))) receiptsMissing++;
    }
    return { paid, receiptsMissing };
  }

  /** Receipt on a Paid row: opens the saved one, or gets the pay slip again. Returns a problem, if any. */
  async openReceipt(applicantId: string): Promise<string | undefined> {
    const index = await this.index();
    const known = index[applicantId];
    if (known && existsSync(known)) {
      const problem = await shell.openPath(known);
      return problem || undefined;
    }
    try {
      const applicant = await this.api().getApplicant(applicantId);
      if (!applicant.portal) return "This application has no ID on the portal.";
      const path = await this.saveReceipt(applicant);
      if (!path) return "The portal shows no payment for this application yet.";
      return (await shell.openPath(path)) || undefined;
    } catch (e) {
      if (e instanceof PortalLoggedOut) {
        void this.deps.portal.login();
        return "Log in to Aaple Sarkar, then open the receipt again.";
      }
      return e instanceof Error ? e.message : "Couldn't get the receipt.";
    }
  }

  /** Saves receipt-<application ID>.pdf into the applicant's linked folder, or the app's Receipts folder. */
  private async saveReceipt(applicant: Applicant): Promise<string | undefined> {
    if (!applicant.portal) return undefined;
    const receipt = await savePaySlip(this.deps.portal.readerPage(), this.deps.portal.urls, { applicationId: applicant.portal.applicationId, districtId: applicant.portal.districtId });
    const linked = await this.deps.keeper.folderOf(applicant.id);
    const folder = linked && existsSync(linked) ? linked : this.deps.receiptsDir;
    await mkdir(folder, { recursive: true });
    const path = join(folder, `receipt-${applicant.portal.applicationId}.${receipt.ext}`);
    await writeFile(path, receipt.bytes);
    const index = await this.index();
    index[applicant.id] = path;
    await writeFile(this.deps.indexFile, JSON.stringify(index));
    return path;
  }

  private async index(): Promise<Record<string, string>> {
    return JSON.parse(await readFile(this.deps.indexFile, "utf8").catch(() => "{}")) as Record<string, string>;
  }
}

/**
 * On the portal and not known to be paid. Approved applicants and DGPS rejections (spec 0012) are paid
 * already: their pay slips aren't read again.
 */
function awaitingPayment(a: ApplicantSummary): boolean {
  return Boolean(a.applicationId) && a.stage !== "paid" && a.stage !== "approved" && a.stage !== "published" && a.dgps?.outcome !== "rejected";
}
