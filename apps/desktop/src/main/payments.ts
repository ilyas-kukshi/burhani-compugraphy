import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { shell } from "electron";
import type { ApiClient } from "@bc/api-client";
import { backOnPortal, goToQr, paySlipUrl, PortalLoggedOut, printOnlyReceipt, readPaySlip, savePaySlip, type PaySlip, type PortalPage, type SavedApplication } from "@bc/automation";
import type { Applicant, ApplicantSummary, PayStartResult, PayView, PayWindowView } from "@bc/contracts";
import type { FolderKeeper } from "./documents.js";
import { electronPage } from "./electronPage.js";
import { savedReceipt } from "./receipts.js";
import type { PaymentWindow } from "./paymentWindow.js";
import type { PortalWindow } from "./portalWindow.js";
import type { SummaryLinks } from "./summaryLinks.js";

const QR_MINUTES = 5;

type Paid = { paidOn: string; transactionNo?: string };
const paidFrom = (slip: PaySlip): Paid | undefined =>
  slip.transactionNo && slip.paidOn ? { paidOn: slip.paidOn, transactionNo: slip.transactionNo } : undefined;
const WATCH_MS = 3000;
const LIST_EVERY_MS = 20_000;
const PAID_STAGES = new Set(["paid", "approved", "published"]);

/** One applicant's payment in its own tab of the payment window (spec 0016). */
interface Tab {
  applicant: Applicant;
  saved: SavedApplication;
  view: PayView;
  page: PortalPage;
  watch?: ReturnType<typeof setInterval>;
  lastListCheck: number;
  checking: boolean;
  /** Going through the gateway right now. */
  going: boolean;
}

/**
 * Paying (spec 0006), several at once (spec 0016): each applicant gets a tab in the payment window, opened
 * as far as its checked payment summary; choosing a tab goes on to the UPI QR (a QR expires after 5 minutes,
 * so they aren't all made at once). The operator pays on their phone. "Paid" comes only from the
 * application's pay slip, read in a hidden window; the receipt is saved on this computer and the tab stays
 * open for printing.
 */
export class Payments {
  private readonly tabs = new Map<string, Tab>();
  private active: string | undefined;
  private listeners = new Set<(v: PayWindowView | undefined) => void>();
  private quietRunning = false;
  /**
   * Everything that uses the portal takes turns (fix of 21 Dec 2026): the gazette site keeps one session for
   * the login, so two tabs opening applications at once, or a pay-slip read in between, break each other's
   * steps and the site answers "session expired".
   */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly deps: {
      api: () => ApiClient | undefined;
      portal: PortalWindow;
      window: PaymentWindow;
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

  /** The payment window, while it has tabs: in Sr. No. order. */
  get current(): PayWindowView | undefined {
    if (this.tabs.size === 0) return undefined;
    const tabs = [...this.tabs.values()].map((t) => ({ ...t.view })).sort((a, b) => (a.serial ?? Infinity) - (b.serial ?? Infinity));
    return { tabs, ...(this.active ? { active: this.active } : {}) };
  }

  /** Tabs not yet paid: submitting waits for them (spec 0016). */
  get unpaidOpen(): boolean {
    return [...this.tabs.values()].some((t) => t.view.step !== "paid");
  }

  onChange(listener: (v: PayWindowView | undefined) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    const view = this.current;
    this.listeners.forEach((l) => l(view));
  }

  /** Changes a tab's view; a field given as undefined is removed. */
  private update(tab: Tab, patch: { [K in keyof PayView]?: PayView[K] | undefined }) {
    if (this.tabs.get(tab.applicant.id) !== tab) return; // closed meanwhile
    const next: Record<string, unknown> = { ...tab.view, ...patch };
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
    tab.view = next as unknown as PayView;
    this.emit();
  }

  private api(): ApiClient {
    const api = this.deps.api();
    if (!api) throw new Error("Sign in first.");
    return api;
  }

  /** Runs a step that uses the portal once the one before it has finished. */
  private portalWork<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const { portal } = this.deps;
      const was = portal.busy;
      portal.busy = true; // no status checks in the portal window meanwhile
      try {
        return await work();
      } finally {
        portal.busy = was;
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private withReader<T>(work: (page: PortalPage) => Promise<T>): Promise<T> {
    return this.portalWork(() => work(this.deps.portal.readerPage()));
  }

  /** Shows Aaple Sarkar to log in. Already open for that: only brought to the front, keeping what's typed. */
  private askLogin() {
    if (this.deps.portal.loggingIn) this.deps.portal.show();
    else void this.deps.portal.login();
  }

  /**
   * Pay for these applicants: each the portal already shows paid moves to Paid; the others get a tab,
   * opened as far as the payment summary. Applicants already in a tab are just shown.
   */
  async pay(applicantIds: string[]): Promise<PayStartResult> {
    if (this.deps.submissionRunning()) throw new Error("Wait for the submission to finish.");
    const api = this.api();
    const account = await api.getPortalAccount();
    if (!account) throw new Error("Add the portal account details in Settings first.");
    const single = applicantIds.length === 1;
    let alreadyPaid = 0;
    const opened: Tab[] = [];
    for (const id of applicantIds) {
      if (this.tabs.has(id)) continue;
      const applicant = await api.getApplicant(id);
      if (PAID_STAGES.has(applicant.stage) || applicant.payment) {
        if (single) throw new Error("This application is already paid.");
        continue;
      }
      if (applicant.stage !== "submitted" || !applicant.portal) {
        if (single) throw new Error("Only submitted applications can be paid.");
        continue;
      }
      const saved = { username: account.username, applicationId: applicant.portal.applicationId, districtId: applicant.portal.districtId };
      // Never sent to the payment site twice: if the portal already shows it paid, record that.
      let paid: Paid | undefined;
      try {
        paid = await this.findPaid(saved);
      } catch (e) {
        if (e instanceof PortalLoggedOut) {
          this.askLogin();
          throw new Error("Log in to Aaple Sarkar first, then Pay again.");
        }
        throw e;
      }
      if (paid) {
        await this.recordPaid(applicant, paid);
        alreadyPaid++;
        continue;
      }
      const page = electronPage(this.deps.window.tab(id));
      const tab: Tab = {
        applicant,
        saved,
        page,
        lastListCheck: 0,
        checking: false,
        going: false,
        view: {
          applicantId: id,
          name: `${applicant.newName.first} ${applicant.newName.last}`.trim(),
          applicationId: saved.applicationId,
          ...(applicant.serial !== undefined ? { serial: applicant.serial } : {}),
          step: "ready",
          message: "Opens when you choose this tab.",
        },
      };
      this.tabs.set(id, tab);
      opened.push(tab);
    }
    const shown = applicantIds.find((id) => this.tabs.has(id));
    if (shown) {
      this.deps.window.show();
      if (!this.active || opened.length) this.show(opened[0]?.applicant.id ?? shown);
    }
    this.emit();
    // Only the chosen tab opens its payment now; the others when they're chosen (one portal step at a time).
    const first = this.active ? this.tabs.get(this.active) : undefined;
    if (first?.view.step === "ready") void this.open(first);
    return { opened: opened.length, alreadyPaid };
  }

  private show(applicantId: string) {
    this.active = applicantId;
    this.deps.window.select(applicantId);
  }

  /** Choosing a tab: show it; one not opened yet opens its payment and goes to the QR. */
  async select(applicantId: string): Promise<void> {
    const tab = this.tabs.get(applicantId);
    if (!tab) return;
    this.show(applicantId);
    this.emit();
    if (tab.view.step === "ready") await this.open(tab);
  }

  /** The payment summary (checked) and on to the QR, as one turn on the portal. */
  private async open(tab: Tab) {
    if (tab.going) return;
    tab.going = true;
    this.stopWatching(tab);
    this.update(tab, { step: "opening", message: "Opening the payment…", qrExpiresAt: undefined });
    try {
      const saved = tab.saved;
      const result = await this.portalWork(() => {
        if (this.tabs.get(tab.applicant.id) !== tab) return Promise.resolve(undefined); // closed while waiting
        const summaryUrl = this.deps.summaryLinks.get(saved.applicationId);
        return goToQr(tab.page, this.deps.portal.urls, saved, {
          ...(summaryUrl ? { summaryUrl } : {}),
          onSummary: (url) => this.deps.summaryLinks.set(saved.applicationId, url),
          onDirectFailed: (landed, why) => this.deps.summaryLinks.note(saved.applicationId, `saved link refused: landed on ${landed}: ${why}`),
        });
      });
      if (result) this.afterGateway(tab, result);
    } catch (e) {
      this.failed(tab, e);
    } finally {
      tab.going = false;
    }
  }

  private afterGateway(tab: Tab, result: { step: "qr" } | { step: "manual"; stoppedAt: string }) {
    if (result.step === "qr") this.update(tab, { step: "qr", message: undefined, qrExpiresAt: new Date(Date.now() + QR_MINUTES * 60_000).toISOString() });
    else this.update(tab, { step: "manual", message: `The payment site looked different at “${result.stoppedAt}”. Choose UPI and show the QR in this tab, then pay.`, qrExpiresAt: undefined });
    this.startWatching(tab);
  }

  /** Show a new QR (the old one expired), or Try again: a fresh attempt; an unpaid one blocks nothing. */
  async newQr(applicantId: string): Promise<void> {
    const tab = this.tabs.get(applicantId);
    if (!tab) return;
    this.show(applicantId);
    this.emit();
    await this.open(tab);
  }

  /** I've paid / Check again: read the pay slip now. */
  async check(applicantId: string): Promise<void> {
    const tab = this.tabs.get(applicantId);
    if (!tab || tab.checking) return;
    tab.checking = true;
    const before = tab.view.step;
    this.update(tab, { step: "checking", message: "Checking the portal…" });
    try {
      const row = await this.findPaid(tab.saved);
      if (row) await this.finish(tab, row);
      else this.update(tab, { step: "not_yet", message: "The portal doesn't show this payment yet. It can take a few minutes." });
    } catch (e) {
      this.update(tab, { step: before === "checking" ? "not_yet" : before });
      this.failed(tab, e);
    } finally {
      tab.checking = false;
    }
  }

  /** Closes one tab: nothing changes for that applicant; the background check still finds a payment. */
  closeTab(applicantId: string) {
    const tab = this.tabs.get(applicantId);
    if (!tab) return;
    this.stopWatching(tab);
    this.tabs.delete(applicantId);
    this.deps.window.close(applicantId);
    if (this.tabs.size === 0) {
      this.active = undefined;
      this.deps.window.closeAll();
    } else if (this.active === applicantId) {
      const next = this.current!.tabs[0]!.applicantId;
      void this.select(next);
    }
    this.emit();
    void this.checkQuietly();
  }

  /** Closes the payment window and every tab. */
  cancel() {
    this.forgetTabs();
    this.deps.window.closeAll();
    this.emit();
    void this.checkQuietly();
  }

  /** The operator closed the payment window. */
  windowClosed() {
    this.forgetTabs();
    this.emit();
    void this.checkQuietly();
  }

  showWindow() {
    if (this.tabs.size) this.deps.window.show();
  }

  print(applicantId: string): Promise<void> {
    const tab = this.tabs.get(applicantId);
    // Where the tab shows the pay slip, only the receipt is printed; any other page as it is.
    return this.deps.window.print(applicantId, tab && ((page) => printOnlyReceipt(page, tab.saved.applicationId)));
  }

  /** Prints the application's pay slip (the official receipt) in its own window. */
  async printReceipt(applicantId: string): Promise<string | undefined> {
    const tab = this.tabs.get(applicantId);
    if (!tab) return "This tab is closed.";
    try {
      // Reading it first logs the gazette site in for this application, so the slip shows in the new window.
      const slip = await this.withReader((page) => readPaySlip(page, this.deps.portal.urls, tab.saved));
      if (!slip.transactionNo) return "The portal shows no payment for this application yet.";
      await this.deps.window.printAddress(paySlipUrl(this.deps.portal.urls, tab.saved), `Receipt: ${tab.view.name}`, (page) => printOnlyReceipt(page, tab.saved.applicationId));
      return undefined;
    } catch (e) {
      if (e instanceof PortalLoggedOut) {
        this.askLogin();
        return "Log in to Aaple Sarkar, then print the receipt again.";
      }
      return e instanceof Error ? e.message : "Couldn't print the receipt.";
    }
  }

  private forgetTabs() {
    for (const tab of this.tabs.values()) this.stopWatching(tab);
    this.tabs.clear();
    this.active = undefined;
  }

  /** Check payments without being asked (window closed, every few minutes). Never throws. */
  async checkQuietly(): Promise<void> {
    const paying = [...this.tabs.values()].some((t) => !["paid", "failed"].includes(t.view.step));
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

  /** While a tab's QR shows: notice it coming back to the portal, and read the pay slip now and then. */
  private startWatching(tab: Tab) {
    this.stopWatching(tab);
    tab.watch = setInterval(() => void this.tick(tab), WATCH_MS);
  }

  private stopWatching(tab: Tab) {
    if (tab.watch) clearInterval(tab.watch);
    delete tab.watch;
  }

  private async tick(tab: Tab) {
    if (this.tabs.get(tab.applicant.id) !== tab || tab.checking || tab.going || !["qr", "manual", "not_yet"].includes(tab.view.step)) return;
    const back = backOnPortal(await tab.page.url().catch(() => ""), this.deps.portal.urls);
    if (back || Date.now() - tab.lastListCheck > LIST_EVERY_MS) {
      tab.lastListCheck = Date.now();
      const row = await this.findPaid(tab.saved).catch(() => undefined);
      if (row) await this.finish(tab, row);
      else if (back && tab.view.step !== "not_yet") this.update(tab, { step: "not_yet", message: "Back on the portal, but it doesn't show this payment yet." });
    }
  }

  /**
   * Paid or not, from the application's own pay slip on the gazette site (fix of 12 Dec 2026): Aaple
   * Sarkar's list shows only the 5 newest applications, so it can't tell about older ones.
   */
  private async findPaid(saved: SavedApplication): Promise<Paid | undefined> {
    return paidFrom(await this.withReader((page) => readPaySlip(page, this.deps.portal.urls, saved)));
  }

  /** Records the payment and saves the receipt. Returns whether the receipt was saved. */
  private async recordPaid(applicant: Applicant, row: Paid): Promise<boolean> {
    const recorded = await this.api().recordPayment(applicant.id, { paidOn: row.paidOn, ...(row.transactionNo ? { reference: row.transactionNo } : {}) });
    this.deps.changed(applicant.id);
    return Boolean(await this.saveReceipt(recorded).catch(() => undefined));
  }

  /** Paid: recorded, receipt saved, and the tab stays open on whatever the portal showed, for printing. */
  private async finish(tab: Tab, row: Paid) {
    this.stopWatching(tab);
    const saved = await this.recordPaid(tab.applicant, row);
    this.update(tab, { step: "paid", message: saved ? `Paid on ${row.paidOn}. Receipt saved.` : `Paid on ${row.paidOn}. The receipt couldn't be saved yet: use Receipt on the row.`, qrExpiresAt: undefined });
  }

  private failed(tab: Tab, e: unknown) {
    this.stopWatching(tab);
    if (e instanceof PortalLoggedOut) {
      this.update(tab, { step: "failed", message: "Aaple Sarkar asked to log in again. Log in, then press Try again." });
      this.askLogin();
      return;
    }
    this.update(tab, { step: "failed", message: e instanceof Error ? e.message : "Something went wrong; nothing was paid." });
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

  /**
   * Opens a receipt: of the applicant's current application, or of an earlier one, by its ID (spec 0025).
   * The saved file if there is one, otherwise the pay slip again. Returns a problem, if any.
   */
  async openReceipt(applicantId: string, applicationId?: string): Promise<string | undefined> {
    try {
      const applicant = await this.api().getApplicant(applicantId);
      const portal = applicationId ? [applicant.portal, ...(applicant.earlier ?? []).map((e) => e.portal)].find((p) => p?.applicationId === applicationId) : applicant.portal;
      if (!portal) return "This application has no ID on the portal.";
      const linked = await this.deps.keeper.folderOf(applicantId);
      const known = savedReceipt(portal.applicationId, (await this.index())[applicantId], [linked, this.deps.receiptsDir]);
      const path = known ?? (await this.saveReceipt(applicant, portal));
      if (!path) return "The portal shows no payment for this application yet.";
      return (await shell.openPath(path)) || undefined;
    } catch (e) {
      if (e instanceof PortalLoggedOut) {
        this.askLogin();
        return "Log in to Aaple Sarkar, then open the receipt again.";
      }
      return e instanceof Error ? e.message : "Couldn't get the receipt.";
    }
  }

  /** Saves receipt-<application ID>.pdf into the applicant's linked folder, or the app's Receipts folder. */
  private async saveReceipt(applicant: Applicant, portal = applicant.portal): Promise<string | undefined> {
    if (!portal) return undefined;
    const receipt = await this.withReader((page) => savePaySlip(page, this.deps.portal.urls, { applicationId: portal.applicationId, districtId: portal.districtId }));
    const linked = await this.deps.keeper.folderOf(applicant.id);
    const folder = linked && existsSync(linked) ? linked : this.deps.receiptsDir;
    await mkdir(folder, { recursive: true });
    const path = join(folder, `receipt-${portal.applicationId}.${receipt.ext}`);
    await writeFile(path, receipt.bytes);
    if (portal.applicationId === applicant.portal?.applicationId) {
      const index = await this.index();
      index[applicant.id] = path;
      await writeFile(this.deps.indexFile, JSON.stringify(index));
    }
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
