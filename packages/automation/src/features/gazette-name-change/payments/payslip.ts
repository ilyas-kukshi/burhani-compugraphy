import { exists, type PortalPage } from "../../../page.js";
import { PortalLoggedOut } from "../errors.js";
import { paths, sel, type PortalUrls } from "../portal.js";

/**
 * The gazette site's Pay Slip (seen 12 Dec 2026): `/MakePayment/ViewPayementRecipt?ApplicationId=…`
 * opens for any of the account's applications by its ID. Once paid it shows the transaction number and
 * date (व्यवहार क्रमांक / व्यवहार तारीख); before that they're empty. It's also the real receipt.
 * Aaple Sarkar's own list shows only the 5 newest applications, so it can't tell about older ones.
 */
export interface PaySlip {
  applicationId: string;
  transactionNo?: string;
  /** dd/mm/yyyy */
  paidOn?: string;
}

export interface PaySlipFor {
  applicationId: string;
  districtId: string;
}

export const paySlipUrl = (urls: PortalUrls, a: PaySlipFor) =>
  `${urls.gazette}/MakePayment/ViewPayementRecipt?ApplicationId=${encodeURIComponent(a.applicationId)}&IsOld=False&DistrictId=${encodeURIComponent(a.districtId || "519")}&ServiceId=2239`;

/** Logs the gazette site in for this application, the way "Go To Department Dashboard" does (plain page loads only). */
async function handOff(page: PortalPage, urls: PortalUrls, applicationId: string): Promise<void> {
  // Always loaded fresh (fix of 1 Jan 2027): this hidden window may still show the login page from a try
  // before the operator logged in, in the portal window.
  await page.goto(urls.aapleSarkar + paths.aapleHome, 60_000);
  if (!(await exists(page, sel.aapleLoggedIn))) throw new PortalLoggedOut();
  const address = await page.evaluate<string>(
    `async (appid) => {
      const r = await fetch("/en/Department/GridCallService?" + new URLSearchParams({ Serviceid: "2239", UlbId: "NA", ULBDistrict1: "NA", Appid: appid }), { credentials: "include" });
      try { return JSON.parse(await r.text()) || ""; } catch { return ""; }
    }`,
    applicationId,
  );
  if (!address) throw new Error("Aaple Sarkar didn't open the gazette site for this application");
  const target = new URL(address);
  target.protocol = new URL(urls.gazette).protocol; // the real answer says http:// for an https site
  await page.goto(target.href, 60_000);
}

async function fetchSlip(page: PortalPage, urls: PortalUrls, a: PaySlipFor): Promise<PaySlip> {
  return page.evaluate<PaySlip>(
    `async (url) => {
      const html = await (await fetch(url, { credentials: "include" })).text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.querySelectorAll("script, style").forEach((e) => e.remove());
      const text = (doc.body ? doc.body.textContent : "").replace(/\\s+/g, " ");
      const field = (label, pattern) => (new RegExp(label + "\\\\s*:\\\\s*(" + pattern + ")").exec(text) || [])[1] || "";
      const slip = { applicationId: field("अर्ज क्रमांक", "\\\\d*") };
      const txn = field("व्यवहार क्रमांक", "\\\\d*");
      const date = field("व्यवहार तारीख", "\\\\d{2}/\\\\d{2}/\\\\d{4}");
      if (txn) slip.transactionNo = txn;
      if (date) slip.paidOn = date;
      return slip;
    }`,
    paySlipUrl(urls, a),
  );
}

/** Whether the portal shows this application paid: its pay slip, read by ID. */
export async function readPaySlip(page: PortalPage, urls: PortalUrls, a: PaySlipFor): Promise<PaySlip> {
  if ((await page.url()).startsWith(urls.gazette)) {
    const slip = await fetchSlip(page, urls, a).catch(() => undefined);
    if (slip?.applicationId === a.applicationId) return slip;
  }
  await handOff(page, urls, a.applicationId);
  const slip = await fetchSlip(page, urls, a);
  if (slip.applicationId !== a.applicationId) throw new Error("the gazette site didn't show the pay slip for this application");
  return slip;
}

/** The pay slip as the receipt: the page itself, printed to PDF where the browser can. */
export async function savePaySlip(page: PortalPage, urls: PortalUrls, a: PaySlipFor): Promise<{ bytes: Uint8Array; ext: "pdf" | "html" }> {
  const slip = await readPaySlip(page, urls, a);
  if (!slip.transactionNo) throw new Error("the pay slip shows no payment yet");
  await page.goto(paySlipUrl(urls, a), 60_000);
  if (page.savePdf) return { bytes: await page.savePdf(), ext: "pdf" };
  const html = await page.evaluate<string>("() => document.documentElement.outerHTML");
  return { bytes: new TextEncoder().encode(html), ext: "html" };
}
