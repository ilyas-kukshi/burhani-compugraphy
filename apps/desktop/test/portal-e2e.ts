/**
 * Spec 0005 AC 6 inside Electron: the same submission flow, driven through the app's own window adapter
 * (electronPage), against the fake portal. Run by `npm run portal-e2e` (CI on Mac and Windows).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { app, BrowserWindow, shell } from "electron";
import { choose, downloadReceipt, fill, goToQr, portalStatus, readPaymentList, runBatch, type PreparedFile } from "@bc/automation";
import { FakePortal, OPERATOR } from "@bc/automation/testing";
import type { Applicant, SubmissionEvent } from "@bc/contracts";
import { applySubmissionEvent, changeRequestedRecord } from "@bc/core";
import { electronPage } from "../src/main/electronPage.js";
import { PortalWindow } from "../src/main/portalWindow.js";
import { PaymentWindow } from "../src/main/paymentWindow.js";
import { Payments } from "../src/main/payments.js";
import { SummaryLinks } from "../src/main/summaryLinks.js";
import { PARTITION } from "../src/main/portalWindow.js";
import { approvalPagesE2e } from "./approval-e2e.js";
import type { ApiClient } from "@bc/api-client";
import type { FolderKeeper } from "../src/main/documents.js";

const fail = (message: string): never => {
  throw new Error(message);
};

async function main() {
  await approvalPagesE2e();
  const portal = new FakePortal();
  const urls = await portal.start();
  const win = new BrowserWindow({ show: false, webPreferences: { partition: "e2e-portal", backgroundThrottling: false, sandbox: true, contextIsolation: true } });
  const page = electronPage(win.webContents);

  console.log("  fake portal at", urls.aapleSarkar, urls.gazette);
  // The operator logs in (typed here as they would).
  await page.goto(`${urls.aapleSarkar}/en`);
  console.log("  login page open");
  await fill(page, "#UserName", OPERATOR.username);
  await fill(page, "#Password", OPERATOR.password);
  await fill(page, "#Captcha", OPERATOR.captcha);
  await choose(page, "#District", "517");
  await page.click("#btnLogin", { navigation: true });
  console.log("  logged in, now at", await page.url());
  const status = await portalStatus(page, urls);
  if (status !== "ready") fail(`status after login: ${status}`);

  const dir = mkdtempSync(join(tmpdir(), "bc-e2e-"));
  const file = (name: string) => {
    const path = join(dir, name);
    writeFileSync(path, Buffer.alloc(4096, 3));
    return path;
  };
  const files: PreparedFile[] = [
    { slot: "photo", path: file("photo.jpg") },
    { slot: "photo_proof:pan", path: file("pan.pdf") },
    { slot: "address_proof:aadhaar", path: file("aadhaar.pdf") },
    { slot: "application_form", path: file("form.pdf") },
  ];
  const by = { id: "u1", name: "E2E" };
  const store = new Map<string, Applicant>();
  for (const [id, first] of [["a1", "ANITA"], ["a2", "BHAVNA"], ["a3", "CHITRA"]] as const) {
    store.set(id, {
      id,
      oldName: { first, last: "PATIL" },
      newName: { first, last: "SHAH" },
      source: "handwritten_form",
      stage: "ready_to_submit",
      details: {
        source: "handwritten_form",
        oldName: { first, last: "PATIL" },
        newName: { first, last: "SHAH" },
        reason: "DUE TO MARRIAGE",
        address: "12 SHANTI NAGAR, THANE",
        pincode: "400601",
        formMobile: "",
        minor: false,
        location: { district: { id: "517", name: "Thane" }, taluka: { id: "4202", name: "Kalyan" }, village: { id: "5600", name: "Titwala" } },
      },
      version: 1,
      createdAt: new Date().toISOString(),
      createdBy: by,
      updatedAt: new Date().toISOString(),
      updatedBy: by,
    });
  }
  const account = { username: OPERATOR.username, salutation: "MR" as const, dateOfBirth: "15/08/1970", gender: "M" as const, email: "e2e@example.com" };
  const result = await runBatch(
    page,
    { batchId: "b1", applicantIds: ["a1", "a2", "a3"], urls, username: OPERATOR.username },
    {
      prepare: async (id) => ({ ok: true, applicant: store.get(id)!, files, account }),
      report: async (id, event: SubmissionEvent) => {
        const r = applySubmissionEvent(store.get(id)!, event, { by, now: new Date().toISOString() });
        if (!r.ok) throw new Error(r.message);
        store.set(id, r.applicant);
        return r.applicant;
      },
      progress: (p) => console.log(`  ${p.index}/${p.total} ${p.step}`),
      journal: (j) => j.step === "failed" && console.log("  failed:", j.note),
      waitForLogin: async () => fail("unexpected logout"),
      stopRequested: () => false,
    },
  );
  if (result.submitted.length !== 3) fail(`submitted ${result.submitted.join(",")}; failed ${result.failed.join(",")}`);
  if (portal.applications.size !== 3) fail(`portal has ${portal.applications.size} applications`);
  for (const a of portal.applications.values()) {
    if (Object.keys(a.files).sort().join(",") !== "Photoupload,file_10_2622,file_1_2608,file_2_2614") fail(`files on ${a.id}: ${Object.keys(a.files).join(",")}`);
    if (a.fields.VillageId !== "5600" || a.fields.DOB !== "15/08/1970") fail(`fields on ${a.id}`);
  }
  const shot = await page.screenshot();
  if (shot.length < 100) fail("screenshot is empty");

  // Spec 0010: change a2 and update it on the portal through the app's window adapter (attached-documents page).
  const changed = changeRequestedRecord(store.get("a2")!, { by, now: new Date().toISOString() });
  if (!changed.ok) fail(changed.message);
  else store.set("a2", { ...changed.applicant, details: { ...changed.applicant.details, address: "14 SHANTI NAGAR, THANE" } });
  const sameId = store.get("a2")!.portal!.applicationId;
  // The attached-documents page takes JPG only.
  const jpgs: PreparedFile[] = files.map((f) => ({ ...f, path: file(basename(f.path).replace(/\.pdf$/, ".jpg")) }));
  const update = await runBatch(
    page,
    { batchId: "b2", applicantIds: ["a2"], urls, username: OPERATOR.username },
    {
      prepare: async (id) => ({ ok: true, applicant: store.get(id)!, files: jpgs, account }),
      report: async (id, event: SubmissionEvent) => {
        const r = applySubmissionEvent(store.get(id)!, event, { by, now: new Date().toISOString() });
        if (!r.ok) throw new Error(r.message);
        store.set(id, r.applicant);
        return r.applicant;
      },
      progress: () => undefined,
      journal: (j) => j.step === "failed" && console.log("  failed:", j.note),
      waitForLogin: async () => fail("unexpected logout"),
      stopRequested: () => false,
      alreadyPaid: async () => false,
    },
  );
  if (update.submitted.length !== 1 || store.get("a2")!.applicationId !== sameId || portal.applications.size !== 3) fail(`update: ${JSON.stringify(update)}`);
  if (!Object.values(portal.applications.get(sameId)!.fields).includes("14 SHANTI NAGAR, THANE")) fail("update didn't reach the portal");
  if (Object.keys(portal.applications.get(sameId)!.files).length !== 4) fail("documents weren't replaced");
  console.log("  update: same ID, fields and documents replaced");

  // Spec 0006: paying one of them, through the app's window adapter; the list read in a second window.
  const paying = store.get("a1")!.portal!;
  const qr = await goToQr(page, urls, { username: OPERATOR.username, applicationId: paying.applicationId, districtId: paying.districtId });
  if (qr.step !== "qr") fail(`payment stopped at ${JSON.stringify(qr)}`);
  if (portal.applications.get(paying.applicationId)!.paidOn) fail("something approved the payment");
  console.log("  payment: reached the QR");
  const reader = electronPage(new BrowserWindow({ show: false, webPreferences: { partition: "e2e-portal", sandbox: true, contextIsolation: true } }).webContents);
  portal.approvePayment(paying.applicationId, "12/12/2026");
  const row = (await readPaymentList(reader, urls)).find((r) => r.applicationId === paying.applicationId);
  if (row?.paidOn !== "12/12/2026" || !row.receiptUrl) fail(`list: ${JSON.stringify(row)}`);
  const receipt = await downloadReceipt(reader, urls, row!.receiptUrl!, paying.applicationId);
  if (receipt.ext !== "pdf" || !Buffer.from(receipt.bytes).toString().includes(paying.applicationId)) fail("receipt");
  console.log("  payment: paid on the portal's list, receipt downloaded");
  await paySeveral(portal, urls, store, account);
  await portal.stop();
  await loginInThePortalWindow(false);
  await loginInThePortalWindow(true);
  console.log("PORTAL E2E OK");
}

app.whenReady().then(
  () =>
    main().then(
      () => app.exit(0),
      (e: unknown) => {
        console.error("PORTAL E2E FAILED:", e);
        app.exit(1);
      },
    ),
  () => app.exit(1),
);

/**
 * When the app can't open the service itself, the operator clicks Proceed on Aaple Sarkar. The portal
 * opens a blank tab and points it at the gazette site afterwards; the app must follow it (the bug of
 * 12 Dec: the window went white and the strip stayed on "open Change in Name").
 */
async function loginInThePortalWindow(serviceFails: boolean) {
  const portal = new FakePortal();
  const urls = await portal.start();
  if (serviceFails) portal.failures.add("call_service");
  const window = new PortalWindow(urls);
  const states: string[] = [];
  window.onStatus((s) => states.push(s));
  await window.login();
  const page = window.page();
  await page.evaluate("() => new Promise((r) => document.readyState === 'complete' ? r() : addEventListener('load', r))");
  await fill(page, "#UserName", OPERATOR.username);
  await fill(page, "#Password", OPERATOR.password);
  await fill(page, "#Captcha", OPERATOR.captcha);
  await page.click("#btnLogin", { navigation: true });
  const until = (state: string, ms: number) =>
    new Promise<void>((resolve, reject) => {
      if (window.status === state) return resolve();
      const stop = window.onStatus((s) => s === state && (stop(), resolve()));
      setTimeout(() => reject(new Error(`no "${state}" after ${ms} ms; states: ${states.join(" → ")}`)), ms);
    });
  if (!serviceFails) {
    await until("ready", 30_000);
    console.log("  logged in: the app opened Change in Name by itself");
  } else {
    await until("needs_service", 30_000);
    console.log("  the app couldn't open the service; the operator clicks Proceed");
    await page.click("#btnServiceProceed");
    await until("ready", 30_000);
  }
  if (!(await page.url()).includes("/Name/ChangeInName")) fail(`portal window ended on ${await page.url()}`);
  console.log("  followed the portal's new tab to the form");
  window.destroy();
  await portal.stop();
}

/**
 * Spec 0016: Pay several. Each applicant gets a tab in the payment window; only the chosen tab goes on to its
 * QR; paying one leaves its tab open; one already paid gets no tab; closing ends it all.
 */
async function paySeveral(portal: FakePortal, urls: Awaited<ReturnType<FakePortal["start"]>>, store: Map<string, Applicant>, account: { username: string }) {
  // The app's own portal login (the partition the payment tabs share).
  const portalWindow = new PortalWindow(urls);
  await portalWindow.login();
  const login = portalWindow.page();
  await login.evaluate("() => new Promise((r) => document.readyState === 'complete' ? r() : addEventListener('load', r))");
  await fill(login, "#UserName", OPERATOR.username);
  await fill(login, "#Password", OPERATOR.password);
  await fill(login, "#Captcha", OPERATOR.captcha);
  await login.click("#btnLogin", { navigation: true });
  await new Promise<void>((resolve, reject) => {
    if (portalWindow.status === "ready") return resolve();
    const stop = portalWindow.onStatus((s) => s === "ready" && (stop(), resolve()));
    setTimeout(() => reject(new Error("pay several: no login")), 30_000);
  });

  // a1 was paid above (the app doesn't know yet); a2 and a3 are unpaid.
  ["a1", "a2", "a3"].forEach((id, i) => store.set(id, { ...store.get(id)!, serial: 128 + i }));
  const api = {
    getPortalAccount: async () => account,
    getApplicant: async (id: string) => store.get(id)!,
    listApplicants: async () => [...store.values()].map((a) => ({ ...a, applicationId: a.portal?.applicationId })),
    recordPayment: async (id: string, p: { paidOn: string; reference?: string }) => {
      const paid = { ...store.get(id)!, stage: "paid" as const, payment: { paidOn: p.paidOn, ...(p.reference ? { reference: p.reference } : {}) } };
      store.set(id, paid as Applicant);
      return paid;
    },
  } as unknown as ApiClient;
  const dir = mkdtempSync(join(tmpdir(), "bc-pay-"));
  let windowClosedByOperator = 0;
  const paymentWindow = new PaymentWindow({ page: join(dir, "none.html"), preload: join(dir, "none.cjs"), partition: PARTITION, onClosed: () => windowClosedByOperator++ });
  const payments = new Payments({
    api: () => api,
    portal: portalWindow,
    window: paymentWindow,
    keeper: { folderOf: async () => undefined } as unknown as FolderKeeper,
    receiptsDir: join(dir, "Receipts"),
    indexFile: join(dir, "receipts.json"),
    submissionRunning: () => false,
    summaryLinks: new SummaryLinks(join(dir, "links.json")),
    changed: () => undefined,
  });
  const step = (id: string) => payments.current?.tabs.find((t) => t.applicantId === id)?.step;
  const waitFor = (what: string, ok: () => boolean, ms = 60_000) =>
    new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (ok()) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - started > ms) {
          clearInterval(timer);
          reject(new Error(`pay several: ${what}; tabs ${JSON.stringify(payments.current?.tabs.map((t) => [t.applicantId, t.step, t.message]))}`));
        }
      }, 200);
    });

  const started = await payments.pay(["a1", "a2", "a3"]);
  if (started.opened !== 2 || started.alreadyPaid !== 1) fail(`pay several: ${JSON.stringify(started)}`);
  if (store.get("a1")!.stage !== "paid") fail("pay several: a1 wasn't moved to Paid");
  if (payments.current?.tabs.map((t) => t.serial).join() !== "129,130") fail("pay several: tabs not in Sr. No. order");
  await waitFor("a2's QR", () => step("a2") === "qr");
  await waitFor("a3 waiting on its summary", () => step("a3") === "ready");
  const a3 = portal.applications.get(store.get("a3")!.portal!.applicationId)!;
  if (a3.qrShown) fail("pay several: a QR was made for a tab nobody chose");
  console.log("  pay several: two tabs; the chosen one at its QR, the other waiting on its summary");

  await payments.select("a3");
  await waitFor("a3's QR", () => step("a3") === "qr");
  portal.approvePayment(store.get("a2")!.portal!.applicationId, "21/12/2026");
  await payments.check("a2");
  if (step("a2") !== "paid" || store.get("a2")!.stage !== "paid") fail(`pay several: a2 is ${step("a2")}`);
  if (!paymentWindow.isOpen || payments.current?.tabs.length !== 2) fail("pay several: the paid tab didn't stay open");
  console.log("  pay several: one paid; its tab stays open");

  payments.closeTab("a3");
  if (payments.current?.tabs.length !== 1 || store.get("a3")!.stage === "paid") fail("pay several: closing a tab");
  payments.cancel();
  if (payments.current || paymentWindow.isOpen || windowClosedByOperator) fail("pay several: closing the window");
  console.log("  pay several: tabs and window close; nothing paid by closing");

  // Fix of 1 Jan 2027: Receipt while logged out asks to log in, and works after logging in without a restart.
  // Twice: the second time the login ends, the login window must open again too.
  shell.openPath = async () => ""; // don't open a PDF viewer
  const receiptFile = join(dir, "Receipts", `receipt-${store.get("a1")!.portal!.applicationId}.pdf`);
  const ASKS = "Log in to Aaple Sarkar, then open the receipt again.";
  for (const time of ["first", "second"]) {
    rmSync(receiptFile, { force: true });
    portal.endLogin();
    await waitFor(`login window hidden before the ${time} time`, () => !portalWindow.visible);
    const asked = await payments.openReceipt("a1");
    if (asked !== ASKS) fail(`receipt, ${time} time: ${asked}`);
    await waitFor(`login window, ${time} time`, () => portalWindow.visible, 10_000);
    // Closed without logging in: pressing Receipt shows it again.
    await login.evaluate("() => new Promise((r) => document.readyState === 'complete' ? r() : addEventListener('load', r))");
    await new Promise((r) => setTimeout(r, 1500));
    portalWindow.window().close();
    await waitFor("login window closed", () => !portalWindow.visible, 10_000);
    await new Promise((r) => setTimeout(r, 1500)); // the check after closing
    if ((await payments.openReceipt("a1")) !== ASKS) fail("receipt: still logged out");
    await waitFor(`login window again, ${time} time`, () => portalWindow.visible, 10_000);
    await new Promise((r) => setTimeout(r, 1500));
    await fill(login, "#UserName", OPERATOR.username);
    // Pressing Receipt meanwhile keeps what was typed.
    if ((await payments.openReceipt("a1")) !== ASKS) fail("receipt: while logging in");
    await new Promise((r) => setTimeout(r, 1500));
    if ((await login.evaluate<string>("() => document.querySelector('#UserName')?.value ?? ''")) !== OPERATOR.username) fail("receipt: the login page was reloaded while typing");
    await fill(login, "#Password", OPERATOR.password);
    await fill(login, "#Captcha", OPERATOR.captcha);
    await login.click("#btnLogin", { navigation: true });
    await waitFor(`login noticed, ${time} time`, () => !portalWindow.visible, 30_000);
    const problem = await payments.openReceipt("a1");
    if (problem || !existsSync(receiptFile)) fail(`receipt after logging in, ${time} time: ${problem}`);
    const pages = (readFileSync(receiptFile, "latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
    if (pages !== 1) fail(`receipt: ${pages} pages instead of one`);
  }
  console.log("  receipt: after logging in again, without a restart");
  portalWindow.destroy();
}
