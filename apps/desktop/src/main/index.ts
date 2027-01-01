import { join } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { app, BrowserWindow, dialog, ipcMain, safeStorage, session, shell } from "electron";
import { HttpApiClient } from "@bc/api-client";
import type { SignatureBox, SlotId } from "@bc/contracts";
import { CHANNELS, type ApprovalFile } from "../bridge.js";
import { signInThroughBrowser, TokenStore } from "./auth.js";
import { FolderKeeper } from "./documents.js";
import { LinkStore } from "./links.js";
import { LinkStart } from "./linkStart.js";
import { openSaved, paths, PortalLoggedOut } from "@bc/automation";
import { Journal } from "./journal.js";
import { LocationsStore } from "./locationsStore.js";
import { PARTITION, PortalWindow } from "./portalWindow.js";
import { SummaryLinks } from "./summaryLinks.js";
import { Submissions } from "./submissions.js";
import { Updates } from "./updates/index.js";
import { Payments } from "./payments.js";
import { PaymentWindow } from "./paymentWindow.js";
import { DgpsChecker } from "./dgps.js";
import { dgpsClient } from "./dgpsClient.js";
import { viewOnDgps } from "./dgpsWindow.js";
import { approvalPagePdf, saveApprovalPages } from "./approvals.js";
import { gazetteIssueFetcher, saveGazettePages } from "./gazette.js";

/**
 * The desktop app's main process (spec 0004): the window, signing in, and local folders.
 * `--smoke-test` opens the window, waits for the screens to load, and quits (used by CI).
 */
const BACKEND = process.env.BC_BACKEND_URL ?? "https://burhani-compugraphy.vercel.app";
const smokeTest = process.argv.includes("--smoke-test");

if (!app.requestSingleInstanceLock()) app.quit();

let window: BrowserWindow | undefined;
let portal: PortalWindow | undefined;
let updates: Updates | undefined;
let api: HttpApiClient | undefined;

const data = () => app.getPath("userData");
const tokens = () =>
  new TokenStore(join(data(), "sign-in"), {
    encrypt: (t) => (safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(t) : Buffer.from(t)),
    decrypt: (b) => (safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString()),
  });

function clientFor(token: string | undefined) {
  api = token ? new HttpApiClient({ baseUrl: BACKEND, auth: "token", token }) : undefined;
  return api;
}

function createWindow() {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    title: "Burhani Compugraphy",
    backgroundColor: "#F6F7F9",
    show: !smokeTest,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // The hidden portal window must not keep the app running once this one is closed.
  window.on("closed", () => app.quit());
  // Links open in the person's browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });
  void window.loadFile(join(__dirname, "dist/renderer/index.html"));
  if (smokeTest) {
    window.webContents.once("did-finish-load", () => {
      // The screens and the native image library both load.
      void import("sharp").then(
        () => {
          console.log("SMOKE OK");
          app.exit(0);
        },
        (e: unknown) => {
          console.error("SMOKE FAILED: sharp", e);
          app.exit(1);
        },
      );
    });
    window.webContents.once("did-fail-load", (_e, code, description) => {
      console.error("SMOKE FAILED:", code, description);
      app.exit(1);
    });
  }
}

app.whenReady().then(async () => {
  const links = new LinkStore(join(data(), "links.json"));
  const keeper = new FolderKeeper(links, () => api, join(data(), "prepared"), (id) => window?.webContents.send(CHANNELS.changed, id));
  const linkStart = new LinkStart(join(data(), "link-start.txt"));
  clientFor(await tokens().load());

  ipcMain.on(CHANNELS.backendUrl, (event) => {
    event.returnValue = BACKEND;
  });
  ipcMain.handle(CHANNELS.token, () => tokens().load());
  ipcMain.handle(CHANNELS.saveToken, async (_e, token: string | undefined) => {
    await tokens().save(token);
    clientFor(token);
    if (!token) keeper.stop();
  });
  ipcMain.handle(CHANNELS.signIn, async () => {
    let token: string | undefined;
    const signIn = new HttpApiClient({ baseUrl: BACKEND, auth: "token", onToken: (t) => (token = t) });
    await signInThroughBrowser({ websiteUrl: BACKEND, openExternal: (url) => shell.openExternal(url), api: signIn });
    if (!token) throw new Error("Signing in didn't finish. Try again.");
    await tokens().save(token);
    clientFor(token);
    window?.focus();
    void keeper.start();
    return token;
  });
  ipcMain.handle(CHANNELS.view, (_e, id: string) => keeper.view(id));
  ipcMain.handle(CHANNELS.link, async (_e, id: string) => {
    const startAt = (await keeper.folderOf(id)) ?? (await linkStart.get());
    const picked = await dialog.showOpenDialog(window!, {
      title: "Choose this applicant's documents folder",
      properties: ["openDirectory"],
      ...(startAt ? { defaultPath: startAt } : {}),
    });
    const folder = picked.canceled ? undefined : picked.filePaths[0];
    if (!folder) return undefined;
    await linkStart.remember(folder);
    return keeper.link(id, folder);
  });
  ipcMain.handle(CHANNELS.openFolder, async (_e, id: string) => {
    const folder = await keeper.folderOf(id);
    if (folder) await shell.openPath(folder);
  });
  ipcMain.handle(CHANNELS.viewPrepared, async (_e, id: string, slot: SlotId) => {
    const path = keeper.preparedPath(id, slot);
    if (path) await shell.openPath(path);
  });
  ipcMain.handle(CHANNELS.signatureImage, (_e, id: string, box: SignatureBox) => keeper.signatureImage(id, box));
  ipcMain.handle(CHANNELS.linkedFolders, () => keeper.linked());

  // Aaple Sarkar and submitting (spec 0005).
  // BC_PORTAL_AAPLE / BC_PORTAL_GAZETTE point the app at a stand-in portal (reviews and tests only).
  const aaple = process.env.BC_PORTAL_AAPLE;
  const gazette = process.env.BC_PORTAL_GAZETTE;
  portal = new PortalWindow(aaple && gazette ? { aapleSarkar: aaple, gazette } : undefined);
  const journal = new Journal(join(data(), "journal"));
  void journal.prune();
  // v2: lists saved before 0.1.14 could hold the form's stale village box instead of the portal's list.
  const locations = new LocationsStore(join(data(), "live-lists-v2.json"));
  const send = (channel: string, ...args: unknown[]) => window?.webContents.send(channel, ...args);
  const summaryLinks = new SummaryLinks(join(data(), "payment-links.json"));
  const submissions = new Submissions({
    api: () => api,
    portal,
    keeper,
    journal,
    locations,
    runFile: join(data(), "run.json"),
    summaryLinks,
    changed: (id) => send(CHANNELS.changed, id),
  });
  portal.onStatus((state) => send(CHANNELS.portalStatusChanged, state));
  submissions.onChange((run) => {
    send(CHANNELS.portalRunChanged, run);
    if (run?.result) updates?.submissionFinished();
  });

  // Paying and receipts (spec 0006).
  // Spec 0016: one window, a tab per applicant being paid.
  const paymentWindow = new PaymentWindow({
    page: join(__dirname, "dist/renderer/pay.html"),
    preload: join(__dirname, "preload.cjs"),
    partition: PARTITION,
    onClosed: () => payments.windowClosed(),
  });
  const payments: Payments = new Payments({
    api: () => api,
    portal,
    window: paymentWindow,
    keeper,
    receiptsDir: join(data(), "Receipts"),
    indexFile: join(data(), "receipts.json"),
    summaryLinks,
    submissionRunning: () => Boolean(submissions.current && !submissions.current.result),
    changed: (id) => send(CHANNELS.changed, id),
  });
  payments.onChange((v) => {
    send(CHANNELS.payChanged, v);
    paymentWindow.send(CHANNELS.payChanged, v);
  });
  // Payments made outside Pay (Open on portal, another computer) move to Paid without pressing Check payments.
  portal.onClosedByOperator(() => void payments.checkQuietly());
  portal.onStatus((state) => state === "ready" && void payments.checkQuietly());
  setInterval(() => portal?.status === "ready" && void payments.checkQuietly(), 5 * 60_000);
  ipcMain.handle(CHANNELS.payStart, (_e, ids: string[]) => payments.pay(ids));
  ipcMain.handle(CHANNELS.payState, () => payments.current);
  ipcMain.handle(CHANNELS.paySelect, (_e, id: string) => payments.select(id));
  ipcMain.handle(CHANNELS.payCheck, (_e, id: string) => payments.check(id));
  ipcMain.handle(CHANNELS.payNewQr, (_e, id: string) => payments.newQr(id));
  ipcMain.handle(CHANNELS.payPrint, (_e, id: string) => payments.print(id));
  ipcMain.handle(CHANNELS.payPrintReceipt, (_e, id: string) => payments.printReceipt(id));
  ipcMain.handle(CHANNELS.payCloseTab, (_e, id: string) => payments.closeTab(id));
  ipcMain.handle(CHANNELS.payShow, () => payments.showWindow());
  ipcMain.handle(CHANNELS.payCancel, () => payments.cancel());
  ipcMain.on(CHANNELS.payStripHeight, (_e, px: number) => paymentWindow.setStripHeight(px));
  ipcMain.handle(CHANNELS.payCheckAll, () => payments.checkAll());
  ipcMain.handle(CHANNELS.payReceipt, (_e, id: string, applicationId?: string) => payments.openReceipt(id, applicationId));

  // DGPS's decision after payment (spec 0012): asked from this computer, since DGPS doesn't answer cloud
  // servers. Automatically soon after opening, then once a day while the app stays open.
  // Through Electron's session (Chrome's network stack: the Mac's proxy settings and certificates, a browser
  // identity). DGPS doesn't answer plain Node requests.
  const dgpsSession = session.fromPartition("persist:dgps");
  const ask = dgpsClient((input, init) => dgpsSession.fetch(input as string, init as never), { cookies: "session" });
  const dgps = new DgpsChecker({ api: () => api, ask, changed: (id) => send(CHANNELS.changed, id) });
  ipcMain.handle(CHANNELS.dgpsCheck, () => dgps.check("button"));
  ipcMain.handle(CHANNELS.dgpsView, (_e, applicationId: string) => viewOnDgps(String(applicationId)));

  // Gazette pages (spec 0013): the issue comes from DGPS on demand; files go only where the operator chose.
  const gazetteIssue = gazetteIssueFetcher((input, init) => dgpsSession.fetch(input as string, init as never));
  const chosenFolders = new Set<string>();
  const lastFolderFile = join(app.getPath("userData"), "gazette-folder.txt");
  ipcMain.handle(CHANNELS.gazetteIssue, (_e, applicationId: string) => gazetteIssue(String(applicationId)));
  ipcMain.handle(CHANNELS.gazetteChooseFolder, async () => {
    const last = await readFile(lastFolderFile, "utf8").catch(() => undefined);
    const owner = BrowserWindow.getFocusedWindow();
    const options = { title: "Choose where to save the pages", properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[], ...(last ? { defaultPath: last } : {}) };
    const pick = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    const folder = pick.canceled ? undefined : pick.filePaths[0];
    if (folder) {
      chosenFolders.add(folder);
      await writeFile(lastFolderFile, folder).catch(() => undefined);
    }
    return folder;
  });
  ipcMain.handle(CHANNELS.gazetteSave, (_e, folder: string, files: { name: string; bytes: Uint8Array }[]) => {
    if (!chosenFolders.has(folder)) throw new Error("Choose the folder first.");
    return saveGazettePages(folder, files.map((f) => ({ name: String(f.name), bytes: new Uint8Array(f.bytes) })));
  });
  ipcMain.handle(CHANNELS.gazetteShow, async (_e, folder: string) => {
    if (chosenFolders.has(folder)) await shell.openPath(folder);
  });
  // Approval pages (spec 0027): DGPS's own page, one applicant at a time; files go only where the operator chose.
  ipcMain.handle(CHANNELS.approvalPage, (_e, applicationId: string, registrationNumber: string) => approvalPagePdf(String(applicationId), String(registrationNumber)));
  ipcMain.handle(CHANNELS.approvalSave, (_e, folder: string, files: ApprovalFile[], combined: { name: string; bytes: Uint8Array } | undefined) => {
    if (!chosenFolders.has(folder)) throw new Error("Choose the folder first.");
    return saveApprovalPages(folder, files, combined, (id) => keeper.folderOf(id));
  });
  if (!smokeTest) {
    setTimeout(() => void dgps.checkIfDue(), 30_000);
    setInterval(() => void dgps.checkIfDue(), 60 * 60_000);
  }

  // The app keeping itself up to date (spec 0007).
  const running = () => Boolean(submissions.current && !submissions.current.result);
  updates = new Updates(running);
  const u = updates;
  u.onState((state) => send(CHANNELS.updatesChanged, state));
  ipcMain.handle(CHANNELS.updatesState, () => ({ version: u.version, state: u.state, waiting: u.waitingToRestart }));
  ipcMain.handle(CHANNELS.updatesCheck, () => u.check());
  ipcMain.handle(CHANNELS.updatesRestart, () => u.restart());
  if (!smokeTest) u.start();
  const p = portal;
  ipcMain.handle(CHANNELS.portalStatus, () => (p.status === "checking" ? p.check() : p.status));
  ipcMain.handle(CHANNELS.portalRecheck, () => p.check());
  ipcMain.handle(CHANNELS.portalLogin, () => p.login());
  ipcMain.handle(CHANNELS.portalLogout, () => p.logout());
  ipcMain.handle(CHANNELS.portalShow, () => p.show());
  ipcMain.handle(CHANNELS.portalHide, () => p.hide());
  ipcMain.handle(CHANNELS.portalSubmit, (_e, batchId: string, ids: string[]) => {
    // Spec 0016: submitting waits while payments are open in the payment window.
    if (payments.unpaidOpen) throw new Error("Finish or close the payments in the payment window first.");
    return submissions.start(batchId, ids);
  });
  ipcMain.handle(CHANNELS.portalStop, () => submissions.requestStop());
  ipcMain.handle(CHANNELS.portalRun, () => submissions.current);
  ipcMain.handle(CHANNELS.portalInterrupted, () => submissions.interrupted());
  ipcMain.handle(CHANNELS.portalContinue, async () => {
    const run = await submissions.interrupted();
    if (run) submissions.start(run.batchId, run.applicantIds, Math.max(0, run.reached - 1));
  });
  ipcMain.handle(CHANNELS.portalDrop, () => submissions.dropInterrupted());
  ipcMain.handle(CHANNELS.portalJournal, (_e, id: string) => journal.read(id));
  ipcMain.handle(CHANNELS.portalOpenSaved, async (_e, id: string) => {
    const client = api;
    if (!client) return false;
    const [applicant, account] = await Promise.all([client.getApplicant(id), client.getPortalAccount()]);
    if (!applicant.portal || !account) return false;
    p.show();
    p.busy = true;
    try {
      return await openSaved(p.page(), p.urls, { username: account.username, applicationId: applicant.portal.applicationId, districtId: applicant.portal.districtId });
    } catch (e) {
      if (e instanceof PortalLoggedOut) await p.login();
      return false;
    } finally {
      p.busy = false;
    }
  });
  ipcMain.handle(CHANNELS.portalHistory, async () => {
    p.show();
    // Aaple Sarkar's logged-in home lists every application with its ID ("Your transaction history").
    await p.window().loadURL(p.urls.aapleSarkar + paths.aapleHome).catch(() => undefined);
  });
  ipcMain.handle(CHANNELS.portalRefresh, () => submissions.refreshLists((done, total) => send(CHANNELS.portalRefreshProgress, done, total)));
  ipcMain.handle(CHANNELS.portalLiveLists, () => locations.all());
  if (!smokeTest) {
    void p.check();
    p.startRechecks();
  }

  createWindow();
  if (api) void keeper.start();
});

app.on("second-instance", () => {
  if (window?.isMinimized()) window.restore();
  window?.focus();
});
// A ready update goes in place as the app closes (not while a submission runs; spec 0007).
let updatePlaced = false;
app.on("before-quit", (e) => {
  if (!updatePlaced && updates?.state.status === "ready") {
    e.preventDefault();
    updatePlaced = true;
    void updates.beforeQuit().finally(() => app.quit());
    return;
  }
  portal?.destroy();
});
// The main window closing ends the app (the hidden portal window doesn't keep it open).
app.on("window-all-closed", () => app.quit());
