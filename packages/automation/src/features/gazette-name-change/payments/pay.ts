import { pageText, tick, type PortalPage } from "../../../page.js";
import { SubmissionStopped } from "../errors.js";
import { sel, type PortalUrls } from "../portal.js";
import { openSavedForm } from "../submit.js";
import { clickText, waitForText } from "./text.js";

export interface SavedApplication {
  username: string;
  applicationId: string;
  districtId: string;
}

/** Where paying got to: the QR is showing, or a step wasn't found and the operator carries on. */
export type PayStep = { step: "qr" } | { step: "manual"; stoppedAt: string };

/**
 * The gateway, as done by hand (notes of 11 Dec 2026), each step found by its words. Stops at the QR:
 * nothing here approves a payment; that happens on the operator's phone.
 */
const GATEWAY: Array<{ name: string; click: RegExp; then?: RegExp }> = [
  { name: "Net Banking", click: /^net\s*banking$/i, then: /pay\s*gov\s*india/i },
  { name: "Pay Gov India", click: /pay\s*gov\s*india/i },
  { name: "the confirmation", click: /^(submit|confirm|proceed)$/i },
  { name: "UPI", click: /^upi$/i },
  { name: "Show QR", click: /^show\s*qr$/i, then: /scan|qr/i },
];

/** Reopens the saved application and goes to its payment summary; checks the ID and the fee there. */
export async function openPaymentSummary(page: PortalPage, urls: PortalUrls, saved: SavedApplication): Promise<void> {
  await openSavedForm(page, urls, saved);
  await tick(page, sel.declaration, true);
  page.takeDialogs();
  await page.click(sel.proceed);
  const until = Date.now() + 8000;
  while (Date.now() < until && (await page.url()).includes("/Name/ChangeInName")) await new Promise((r) => setTimeout(r, 250));
  if ((await page.url()).includes("/Name/ChangeInName")) await page.click(sel.proceed, { navigation: true, timeoutMs: 120_000 }).catch(() => undefined);
  if ((await page.url()).includes("PressAttach")) await page.click(sel.pressAttachContinue, { navigation: true, timeoutMs: 120_000 }).catch(() => undefined);
  const url = await page.url();
  const text = url.includes("/MakePayment/Summary") ? await pageText(page) : "";
  if (!text.replace(/\s/g, "").includes(saved.applicationId) || !/500/.test(text)) {
    throw new SubmissionStopped({ kind: "after_create", applicationId: saved.applicationId, detail: "the payment summary didn't show this application" });
  }
}

/** Pay (spec 0006): payment summary → Proceed To Payment → … → Show QR. */
export async function goToQr(page: PortalPage, urls: PortalUrls, saved: SavedApplication): Promise<PayStep> {
  await openPaymentSummary(page, urls, saved);
  if (!(await clickText(page, /^proceed\s*to\s*payment$/i, 15_000))) return { step: "manual", stoppedAt: "Proceed To Payment" };
  for (const step of GATEWAY) {
    if (!(await clickText(page, step.click, 30_000))) return { step: "manual", stoppedAt: step.name };
    if (step.then && !(await waitForText(page, step.then, 30_000))) return { step: "manual", stoppedAt: step.name };
  }
  return { step: "qr" };
}

/** Back on the portal after the payment site (the site returns there once paid or cancelled). */
export const backOnPortal = (url: string, urls: PortalUrls) =>
  (url.startsWith(urls.aapleSarkar) && !/\/(PGREQ|billdesk)\//i.test(url)) || url.startsWith(urls.gazette);
