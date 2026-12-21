import { pageText, tick, type PortalPage } from "../../../page.js";
import { SubmissionStopped } from "../errors.js";
import { sel, type PortalUrls } from "../portal.js";
import { openSavedForm } from "../submit.js";
import { clickText, waitForButtonGone, waitForText } from "./text.js";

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
const GATEWAY: Array<{ name: string; click: RegExp; then?: RegExp; gone?: boolean }> = [
  { name: "Net Banking", click: /^net\s*banking$/i, then: /pay\s*gov\s*india/i },
  { name: "Pay Gov India", click: /pay\s*gov\s*india/i },
  { name: "the confirmation", click: /^(submit|confirm|proceed)$/i },
  { name: "UPI", click: /^upi$/i },
  // The button itself says "QR": the step is done only once it has gone (the QR page is showing).
  { name: "Show QR", click: /^show\s*qr$/i, gone: true },
];

/** Reopens the saved application and goes to its payment summary; checks the ID and the fee there. */
/** Where the payment summary was last seen (saved on this computer), and a place to keep a new one. */
export interface SummaryLinks {
  summaryUrl?: string;
  onSummary?(url: string): void;
  /** The saved address didn't show the summary: where it landed (path only) and why. */
  onDirectFailed?(landedPath: string, why: string): void;
}

const showsSummary = async (page: PortalPage, applicationId: string) => {
  if (!(await page.url()).includes("/MakePayment/Summary")) return false;
  const text = await pageText(page);
  return text.replace(/\s/g, "").includes(applicationId) && /500/.test(text);
};

/**
 * The payment summary for a saved application. Straight to its saved address when there is one and it
 * still shows this application; otherwise the long way: reopen the form → Proceed → attached documents →
 * Continue.
 */
export async function openPaymentSummary(page: PortalPage, urls: PortalUrls, saved: SavedApplication, links: SummaryLinks = {}): Promise<"link" | "form"> {
  if (links.summaryUrl) {
    let why = "";
    const direct = await page
      .goto(links.summaryUrl, 60_000)
      .then(async () => {
        if (await showsSummary(page, saved.applicationId)) return true;
        why = (await pageText(page).catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 160);
        return false;
      })
      .catch((e: unknown) => {
        why = e instanceof Error ? e.message : "didn't load";
        return false;
      });
    if (direct) return "link";
    const landed = await page.url().catch(() => "");
    links.onDirectFailed?.(landed.replace(/\?.*$/, ""), why);
  }
  await openSavedForm(page, urls, saved);
  await tick(page, sel.declaration, true);
  page.takeDialogs();
  await page.click(sel.proceed);
  const until = Date.now() + 8000;
  while (Date.now() < until && (await page.url()).includes("/Name/ChangeInName")) await new Promise((r) => setTimeout(r, 250));
  if ((await page.url()).includes("/Name/ChangeInName")) await page.click(sel.proceed, { navigation: true, timeoutMs: 120_000 }).catch(() => undefined);
  if ((await page.url()).includes("PressAttach")) await page.click(sel.pressAttachContinue, { navigation: true, timeoutMs: 120_000 }).catch(() => undefined);
  if (!(await showsSummary(page, saved.applicationId))) {
    throw new SubmissionStopped({ kind: "after_create", applicationId: saved.applicationId, detail: "the payment summary didn't show this application" });
  }
  links.onSummary?.(await page.url());
  return "form";
}

/** Pay (spec 0006): payment summary → Proceed To Payment → … → Show QR. */
export async function goToQr(page: PortalPage, urls: PortalUrls, saved: SavedApplication, links: SummaryLinks = {}): Promise<PayStep> {
  await openPaymentSummary(page, urls, saved, links);
  return summaryToQr(page);
}

/**
 * From an open payment summary to the QR (spec 0016: a tab waits on its summary until it's chosen, because a
 * QR expires after 5 minutes). Stops at the QR; nothing here approves a payment.
 */
export async function summaryToQr(page: PortalPage): Promise<PayStep> {
  if (!(await clickText(page, /^proceed\s*to\s*payment$/i, 15_000))) return { step: "manual", stoppedAt: "Proceed To Payment" };
  for (const step of GATEWAY) {
    if (!(await clickText(page, step.click, 30_000))) return { step: "manual", stoppedAt: step.name };
    if (step.then && !(await waitForText(page, step.then, 30_000))) return { step: "manual", stoppedAt: step.name };
    if (step.gone && !(await waitForButtonGone(page, step.click, 30_000))) return { step: "manual", stoppedAt: step.name };
  }
  return { step: "qr" };
}

/** Back on the portal after the payment site (the site returns there once paid or cancelled). */
export const backOnPortal = (url: string, urls: PortalUrls) =>
  (url.startsWith(urls.aapleSarkar) && !/\/(PGREQ|billdesk)\//i.test(url)) || url.startsWith(urls.gazette);
