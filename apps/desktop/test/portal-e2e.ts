/**
 * Spec 0005 AC 6 inside Electron: the same submission flow, driven through the app's own window adapter
 * (electronPage), against the fake portal. Run by `npm run portal-e2e` (CI on Mac and Windows).
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { app, BrowserWindow } from "electron";
import { choose, downloadReceipt, fill, goToQr, portalStatus, readPaymentList, runBatch, type PreparedFile } from "@bc/automation";
import { FakePortal, OPERATOR } from "@bc/automation/testing";
import type { Applicant, SubmissionEvent } from "@bc/contracts";
import { applySubmissionEvent, changeRequestedRecord } from "@bc/core";
import { electronPage } from "../src/main/electronPage.js";
import { PortalWindow } from "../src/main/portalWindow.js";

const fail = (message: string): never => {
  throw new Error(message);
};

async function main() {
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
