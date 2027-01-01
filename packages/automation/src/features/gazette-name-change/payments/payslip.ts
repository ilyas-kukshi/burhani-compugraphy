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

/**
 * Makes the pay slip page print as the receipt alone, on one page (asked 1 Jan 2027: it came out as three,
 * the site's heading, the receipt and an empty one). Only printing changes; the page looks the same on screen.
 *
 * The receipt is the largest part of the page around the application ID without the site's own heading and
 * footer, less the Print button above it and the "Visit our website" line below. It's found by its words, in
 * Marathi or English, as the page's markup isn't ours. Returns false, changing nothing, if it isn't there.
 * It's sized to fit both A4 and Letter, whichever paper the print dialog has.
 */
export function printOnlyReceipt(page: Pick<PortalPage, "evaluate">, applicationId: string): Promise<boolean> {
  return page.evaluate<boolean>(
    `(id) => {
      const SITE = /©|Copyright|Disclaimer/i;
      const RECEIPT = /Acknowledgement Details|पोचपावती|रोखपाल/;
      const ofSite = (el) => SITE.test(el.innerText || "") || el.querySelector("a[href*='LogOff' i]") !== null;
      const at = [...document.body.querySelectorAll("*")].find((el) => el.innerText && el.innerText.includes(id) && ![...el.children].some((c) => (c.innerText || "").includes(id)));
      if (!at || ofSite(at)) return false;
      let receipt = at;
      while (receipt !== document.body && receipt.parentElement && !ofSite(receipt.parentElement)) receipt = receipt.parentElement;
      if (!RECEIPT.test(receipt.innerText)) return false;

      const mark = (el, name) => el.setAttribute("data-bc-print", name);
      document.querySelectorAll("[data-bc-print]").forEach((el) => el.removeAttribute("data-bc-print"));
      document.getElementById("bc-print")?.remove();
      mark(receipt, "receipt");
      for (let el = receipt; el !== document.body && el.parentElement; el = el.parentElement) {
        for (const other of el.parentElement.children) if (other !== el) mark(other, "no");
        mark(el.parentElement, "around");
      }
      for (const el of receipt.querySelectorAll("a, button, input, p, div, span, td, center, label")) {
        const words = (el.tagName === "INPUT" ? el.value : el.innerText || "").trim();
        if (/^(Print|प्रिंट|मुद्रित करा)$/i.test(words) || /^Visit our website.*$/i.test(words)) mark(el, "no");
      }

      const style = document.createElement("style");
      style.id = "bc-print";
      const css = (zoom) => \`
        @page { size: A4; margin: 10mm; }
        html, body { background: #fff !important; }
        [data-bc-print="no"] { display: none !important; }
        html, body, [data-bc-print="around"] { display: block !important; position: static !important; float: none !important; width: auto !important; min-width: 0 !important; max-width: none !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: #fff !important; overflow: visible !important; transform: none !important; }
        html::before, html::after, body::before, body::after, [data-bc-print="around"]::before, [data-bc-print="around"]::after { content: none !important; display: none !important; }
        [data-bc-print="receipt"] { display: flow-root !important; position: static !important; float: none !important; box-sizing: border-box !important; width: 190mm !important; min-width: 0 !important; max-width: none !important; height: auto !important; min-height: 0 !important; margin: 0 auto !important; padding: 0 !important; background: #fff !important; zoom: \${zoom}; }
        [data-bc-print="receipt"], [data-bc-print="receipt"] * { break-before: auto !important; break-after: auto !important; }\`;
      document.head.append(style);
      // Measured as it will print: 190 mm wide, and at most the height left on Letter, the shorter paper.
      const ROOM = (279 - 20 - 7) * 96 / 25.4;
      let zoom = 1;
      for (let i = 0; i < 40; i++) {
        style.textContent = css(zoom);
        const height = receipt.getBoundingClientRect().height;
        if (height <= ROOM) break;
        zoom = Math.floor(Math.min(zoom - 0.01, (zoom * ROOM) / height) * 1000) / 1000;
      }
      style.media = "print";
      return true;
    }`,
    applicationId,
  );
}

/** The pay slip as the receipt: the page itself (the receipt alone, on one page), printed to PDF where the browser can. */
export async function savePaySlip(page: PortalPage, urls: PortalUrls, a: PaySlipFor): Promise<{ bytes: Uint8Array; ext: "pdf" | "html" }> {
  const slip = await readPaySlip(page, urls, a);
  if (!slip.transactionNo) throw new Error("the pay slip shows no payment yet");
  await page.goto(paySlipUrl(urls, a), 60_000);
  // Failing to trim it never loses the receipt: then it's saved as the site prints it.
  await printOnlyReceipt(page, a.applicationId).catch(() => false);
  if (page.savePdf) return { bytes: await page.savePdf(), ext: "pdf" };
  const html = await page.evaluate<string>("() => document.documentElement.outerHTML");
  return { bytes: new TextEncoder().encode(html), ext: "html" };
}
