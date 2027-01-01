import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Browser, BrowserContext, Page } from "playwright-core";
import type { Applicant, SubmissionEvent } from "@bc/contracts";
import { applySubmissionEvent } from "@bc/core";
import { FakePortal, OPERATOR } from "../../../test/fakePortal.js";
import { launchChrome, logInLikeTheOperator, playwrightPage } from "../../../test/playwrightPage.js";
import type { PortalPage } from "../../../page.js";
import { PortalLoggedOut } from "../errors.js";
import { runBatch } from "../run.js";
import { readPaymentList } from "./history.js";
import { backOnPortal, openPaymentSummary, goToQr, summaryToQr } from "./pay.js";
import { downloadReceipt, ReceiptNotAvailable } from "./receipt.js";
import { paySlipUrl, printOnePage, readPaySlip, savePaySlip } from "./payslip.js";

/** Spec 0006 AC 3-5, 8 against the fake portal and its payment site, with real Chrome. */
const ilyas = { id: "u1", name: "Ilyas" };
const dir = mkdtempSync(join(tmpdir(), "bc-pay-"));
const file = (name: string) => {
  const p = join(dir, name);
  writeFileSync(p, Buffer.alloc(1024, 1));
  return p;
};
const FILES = [
  { slot: "photo" as const, path: file("photo.jpg") },
  { slot: "photo_proof:aadhaar" as const, path: file("pp.pdf") },
  { slot: "address_proof:aadhaar" as const, path: file("ap.pdf") },
  { slot: "application_form" as const, path: file("form.pdf") },
];

let browser: Browser;
let context: BrowserContext;
let raw: Page;
let page: PortalPage;
let portal: FakePortal;

beforeAll(async () => {
  browser = await launchChrome();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});
beforeEach(async () => {
  portal = new FakePortal();
  await portal.start();
  context = await browser.newContext();
  raw = await context.newPage();
  page = playwrightPage(raw);
  await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
});
afterEach(async () => {
  await context.close();
  await portal.stop();
});

const pdfPages = (pdf: Uint8Array) => (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
/** What would be printed: the page's visible text with its print styles on. */
async function printedText() {
  await raw.emulateMedia({ media: "print" });
  const text = await raw.evaluate(() => document.body.innerText);
  await raw.emulateMedia({ media: null });
  return text;
}

/** One applicant submitted on the fake portal (spec 0005), to pay. */
async function submitted() {
  let a: Applicant = {
    id: "a1",
    oldName: { first: "JON", last: "DOE" },
    newName: { first: "JOHN", last: "DOE" },
    source: "generated_form",
    stage: "ready_to_submit",
    details: {
      source: "generated_form",
      oldName: { first: "JON", last: "DOE" },
      newName: { first: "JOHN", last: "DOE" },
      reason: "DUE TO MARRIAGE",
      address: "1 MARINE DRIVE, MUMBAI",
      pincode: "400020",
      formMobile: "",
      minor: false,
      location: { district: { id: "517", name: "Thane" }, taluka: { id: "4202", name: "Kalyan" }, village: { id: "5600", name: "Titwala" } },
    },
    version: 1,
    createdAt: "2026-12-12T00:00:00.000Z",
    createdBy: ilyas,
    updatedAt: "2026-12-12T00:00:00.000Z",
    updatedBy: ilyas,
  };
  await runBatch(
    page,
    { batchId: "b1", applicantIds: ["a1"], urls: portal.urls, username: OPERATOR.username },
    {
      prepare: async () => ({ ok: true, applicant: a, files: FILES, account: { username: OPERATOR.username, salutation: "MR", dateOfBirth: "15/08/1970", gender: "M", email: "a@example.com" } }),
      report: async (_id, e: SubmissionEvent) => {
        const r = applySubmissionEvent(a, e, { by: ilyas, now: new Date().toISOString() });
        if (!r.ok) throw new Error(r.message);
        a = r.applicant;
        return a;
      },
      progress: () => undefined,
      journal: () => undefined,
      waitForLogin: async () => undefined,
      stopRequested: () => false,
      summaryLink: (id, url) => summaryLinks.set(id, url),
    },
  );
  expect(a.stage).toBe("submitted");
  return { username: OPERATOR.username, applicationId: a.portal!.applicationId, districtId: a.portal!.districtId };
}

const summaryLinks = new Map<string, string>();

describe("paying (spec 0006)", () => {
  it("a submission keeps the payment summary's address", async () => {
    const saved = await submitted();
    expect(summaryLinks.get(saved.applicationId)).toBe(`${portal.urls.gazette}/MakePayment/Summary?str=${saved.applicationId}`);
  }, 90_000);

  it("goes from the payment summary through the payment site to the QR, and stops there", async () => {
    const saved = await submitted();
    expect(await goToQr(page, portal.urls, saved)).toEqual({ step: "qr" });
    const app = portal.applications.get(saved.applicationId)!;
    expect(app.qrShown).toBe(1);
    expect(app.paidOn).toBeUndefined(); // nothing approved: that's the operator's phone
    expect(await raw.textContent("body")).toContain("Scan this QR");
  }, 90_000);

  // Spec 0016: a tab waits on the checked summary, and goes on to the QR when it's chosen.
  it("goes to the QR in two parts: the summary first, the QR later", async () => {
    const saved = await submitted();
    await openPaymentSummary(page, portal.urls, saved);
    expect(portal.applications.get(saved.applicationId)!.qrShown ?? 0).toBe(0);
    expect(await summaryToQr(page)).toEqual({ step: "qr" });
    expect(portal.applications.get(saved.applicationId)!.qrShown).toBe(1);
  }, 90_000);

  // Three trips through the gateway: slow when the whole suite runs at once, so one retry.
  it("finds the buttons by their words however the site lays them out", { timeout: 120_000, retry: 1 }, async () => {
    const saved = await submitted();
    for (let i = 0; i < 3; i++) expect(await goToQr(page, portal.urls, saved)).toEqual({ step: "qr" });
    expect(portal.applications.get(saved.applicationId)!.qrShown).toBe(3);
  });

  it("leaves the window to the operator where a step isn't found", async () => {
    portal.failures.add("gateway_changed");
    const saved = await submitted();
    expect(await goToQr(page, portal.urls, saved)).toEqual({ step: "manual", stoppedAt: "UPI" });
  }, 90_000);

  it("knows it's paid only from the portal's list, then gets the receipt", async () => {
    const saved = await submitted();
    await goToQr(page, portal.urls, saved);
    const before = await readPaymentList(page, portal.urls);
    expect(before.find((r) => r.applicationId === saved.applicationId)).toMatchObject({ status: "Payment Pending" });
    expect(before.find((r) => r.applicationId === saved.applicationId)?.paidOn).toBeUndefined();

    portal.approvePayment(saved.applicationId, "12/12/2026");
    const after = await readPaymentList(page, portal.urls);
    const row = after.find((r) => r.applicationId === saved.applicationId)!;
    expect(row).toMatchObject({ paidOn: "12/12/2026", status: "Under Scrutiny" });
    expect(row.receiptUrl).toMatch(/\/en\/PaymentReceipt\/Receipt\?str=/);

    const receipt = await downloadReceipt(page, portal.urls, row.receiptUrl!, saved.applicationId);
    expect(receipt.ext).toBe("pdf");
    expect(Buffer.from(receipt.bytes).toString()).toContain(saved.applicationId);
  }, 90_000);

  it("won't save Aaple Sarkar's empty receipt page as a receipt", async () => {
    const saved = await submitted();
    portal.failures.add("receipt_empty");
    portal.approvePayment(saved.applicationId, "12/12/2026");
    const row = (await readPaymentList(page, portal.urls)).find((r) => r.applicationId === saved.applicationId)!;
    expect(row.paidOn).toBe("12/12/2026");
    await expect(downloadReceipt(page, portal.urls, row.receiptUrl!, saved.applicationId)).rejects.toBeInstanceOf(ReceiptNotAvailable);
  }, 90_000);

  it("the payment site sends the window back to the portal once paid", async () => {
    const saved = await submitted();
    await goToQr(page, portal.urls, saved);
    expect(backOnPortal(await page.url(), portal.urls)).toBe(false);
    portal.approvePayment(saved.applicationId);
    await raw.waitForURL(/\/en\/Forms\/Home/, { timeout: 10_000 });
    expect(backOnPortal(await page.url(), portal.urls)).toBe(true);
  }, 90_000);

  it("opens a saved payment-summary address directly, skipping the form", async () => {
    const saved = await submitted();
    const summaryUrl = `${portal.urls.gazette}/MakePayment/Summary?str=${saved.applicationId}`;
    const before = portal.reopened;
    expect(await openPaymentSummary(page, portal.urls, saved, { summaryUrl })).toBe("link");
    expect(await goToQr(page, portal.urls, saved, { summaryUrl })).toEqual({ step: "qr" });
    expect(portal.reopened).toBe(before); // the form was never opened
  }, 90_000);

  it("goes the long way when the saved address no longer works, and keeps the new one", async () => {
    const saved = await submitted();
    portal.failures.add("summary_link_expired");
    const kept: string[] = [];
    const how = await openPaymentSummary(page, portal.urls, saved, { summaryUrl: `${portal.urls.gazette}/MakePayment/Summary?str=${saved.applicationId}`, onSummary: (u) => kept.push(u) });
    expect(how).toBe("form");
    expect(portal.reopened).toBeGreaterThan(0);
    expect(kept).toEqual([`${portal.urls.gazette}/MakePayment/Summary?str=${saved.applicationId}`]);
  }, 90_000);

  it("a saved address showing another application isn't used", async () => {
    const other = await submitted();
    const saved = await submitted();
    expect(await openPaymentSummary(page, portal.urls, saved, { summaryUrl: `${portal.urls.gazette}/MakePayment/Summary?str=${other.applicationId}` })).toBe("form");
  }, 120_000);

  // Fix of 12 Dec 2026: Aaple Sarkar's list shows only the 5 newest; the pay slip answers for any one.
  it("tells paid from unpaid by each application's pay slip, even when it's no longer on the list", async () => {
    const saved = await submitted();
    expect(await readPaySlip(page, portal.urls, saved)).toEqual({ applicationId: saved.applicationId });
    portal.approvePayment(saved.applicationId, "11/12/2026");
    for (let i = 0; i < 5; i++) portal.applications.set(`265199000000000097910${i}`, { id: `265199000000000097910${i}`, fields: { DistrictId: "517" }, files: {}, saves: 1 });
    expect((await readPaymentList(page, portal.urls)).some((r) => r.applicationId === saved.applicationId)).toBe(false);
    const slip = await readPaySlip(page, portal.urls, saved);
    expect(slip).toMatchObject({ applicationId: saved.applicationId, paidOn: "11/12/2026" });
    expect(slip.transactionNo).toMatch(/^\d+$/);
    const receipt = await savePaySlip(page, portal.urls, saved);
    expect(receipt.ext).toBe("pdf");
    expect(Buffer.from(receipt.bytes).subarray(0, 5).toString()).toBe("%PDF-");
  }, 120_000);

  // Fix of 1 Jan 2027: the hidden window stayed on the login page it was sent to, so every later try said
  // "log in" again until the app was restarted.
  it("gets the receipt after the operator logs in, in the same window that found the login gone", async () => {
    const saved = await submitted();
    portal.approvePayment(saved.applicationId, "01/01/2027");
    portal.endLogin();
    const reader = playwrightPage(await context.newPage());
    await expect(savePaySlip(reader, portal.urls, saved)).rejects.toBeInstanceOf(PortalLoggedOut);
    await expect(savePaySlip(reader, portal.urls, saved)).rejects.toBeInstanceOf(PortalLoggedOut); // still logged out
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    expect((await savePaySlip(reader, portal.urls, saved)).ext).toBe("pdf");
  }, 120_000);

  // 1 Jan 2027: the pay slip printed on three pages (heading, receipt, empty).
  it("saves and prints the receipt's page as it is, without the heading and the empty page", async () => {
    const saved = await submitted();
    portal.approvePayment(saved.applicationId, "01/01/2027");
    expect(pdfPages((await savePaySlip(page, portal.urls, saved)).bytes)).toBe(1);

    await page.goto(paySlipUrl(portal.urls, saved));
    expect(pdfPages(await page.savePdf!())).toBeGreaterThan(1); // as the site prints it
    const onScreen = await raw.evaluate(() => document.body.innerText);
    expect(await printOnePage(page, saved.applicationId)).toBe(true);
    const printed = await printedText();
    for (const kept of ["पोचपावती", saved.applicationId, "01/01/2027", "500.00", "विक्रेता / रोखपाल", "Visit our website", "Disclaimer and Policies", "Copyright"]) expect(printed).toContain(kept);
    expect(printed).not.toMatch(/Directorate|Log Out/);
    expect(await raw.evaluate(() => document.body.innerText)).toBe(onScreen); // only printing changes
  }, 120_000);

  const ID = "2651990000000000000001";
  const english = (rows: number, inner = "") => `<body style="background:#eee"><div id="top">Welcome ! <a href="/Home/LogOff">Log Out</a></div>
    <div id="content" style="float:left;height:1500px;padding:80px"><center><a href="javascript:window.print()">Print</a></center>
      <div class="box"><table><tr><td>G L I &amp; C.D.NO.PST</td></tr></table><div>Acknowledgement Details</div></div>
      <div class="box"><table><tr><td>Application ID</td><td>: <span>${ID}</span></td></tr>${"<tr><td>Address</td><td>1 MARINE DRIVE</td></tr>".repeat(rows)}</table></div>
      <div class="box"><p>विक्रेता / रोखपाल</p></div>${inner}
      <p>Visit our website www.mahaonline.gov.in and verify your certificate by using the barcode.</p></div>
    <div>Disclaimer and Policies</div><div>Copyright © 2021</div></body>`;

  it("does the same with the English receipt made of several boxes, shrinking a long one to one page", async () => {
    for (const rows of [5, 70]) {
      await raw.setContent(english(rows));
      expect(await printOnePage(page, ID)).toBe(true);
      const printed = await printedText();
      for (const kept of ["G L I & C.D.NO.PST", "Acknowledgement Details", ID, "विक्रेता / रोखपाल", "Print", "Visit our website", "Disclaimer and Policies", "Copyright"]) expect(printed).toContain(kept);
      expect(printed).not.toMatch(/Log Out/);
      expect(pdfPages(await page.savePdf!())).toBe(1);
    }
  }, 60_000);

  it("leaves a page alone that isn't this application's receipt", async () => {
    await raw.setContent(english(5));
    expect(await printOnePage(page, "2651990000000000000002")).toBe(false);
    await raw.setContent(`<body><p>Payment Summary</p><p>${ID}</p></body>`);
    expect(await printOnePage(page, ID)).toBe(false);
    expect(await printedText()).toContain("Payment Summary");
  });
});
