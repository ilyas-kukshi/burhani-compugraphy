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
 * Makes the pay slip print as one page (asked 1 Jan 2027: it came out as three, the site's heading, the
 * receipt and an empty one). The receipt's page stays as the site prints it, with its Print button, the line
 * below it and the footer: only the heading before it and the empty space after it go. Only printing changes;
 * the page looks the same on screen.
 *
 * The receipt is found by its words, in Marathi or English, as the page's markup isn't ours. Returns false,
 * changing nothing, if it isn't there. Made to fit both A4 and Letter, whichever paper the dialog has.
 */
export function printOnePage(page: Pick<PortalPage, "evaluate">, applicationId: string): Promise<boolean> {
  return page.evaluate<boolean>(
    `(id) => {
      const RECEIPT = /Acknowledgement Details|पोचपावती|रोखपाल/;
      const HEADING = /Log ?Out|Directorate of Government Printing/i;
      const isHeading = (el) => HEADING.test(el.innerText || "") || el.querySelector("a[href*='LogOff' i]") !== null;
      const at = [...document.body.querySelectorAll("*")].find((el) => el.innerText && el.innerText.includes(id) && ![...el.children].some((c) => (c.innerText || "").includes(id)));
      if (!at || !RECEIPT.test(document.body.innerText)) return false;

      document.querySelectorAll("[data-bc-print]").forEach((el) => el.removeAttribute("data-bc-print"));
      document.getElementById("bc-print")?.remove();
      for (let el = at; el !== document.body; el = el.parentElement) {
        // The heading and whatever comes before it; what stands between it and the receipt stays.
        const before = [...el.parentElement.children].slice(0, [...el.parentElement.children].indexOf(el));
        const last = before.findLastIndex(isHeading);
        before.slice(0, last + 1).forEach((other) => other.setAttribute("data-bc-print", "no"));
        if (el.parentElement !== document.body) el.parentElement.setAttribute("data-bc-print", "around");
      }

      const MM = 96 / 25.4;
      const PAGE = 259; // mm left on Letter, the shorter paper, between 10 mm margins
      const style = document.createElement("style");
      style.id = "bc-print";
      const css = (zoom) => \`
        @page { size: A4; margin: 10mm; }
        [data-bc-print="no"] { display: none !important; }
        html { height: auto !important; min-height: 0 !important; }
        body { box-sizing: border-box !important; margin: 0 auto !important; min-height: 0 !important; height: \${PAGE / zoom - 1}mm !important; overflow: hidden !important; zoom: \${zoom}; }
        [data-bc-print="around"] { height: auto !important; min-height: 0 !important; }
        body * { break-before: auto !important; break-after: auto !important; break-inside: auto !important; }\`;
      document.head.append(style);

      // Measured as it will print: 190 mm wide, with the site's own print styles on.
      const undo = [];
      const asPrinted = (media) => {
        const was = media.mediaText;
        const now = /\\bprint\\b/i.test(was) ? "all" : /\\bscreen\\b/i.test(was) ? "not all" : was;
        if (now === was) return;
        media.mediaText = now;
        undo.push(() => (media.mediaText = was));
      };
      for (const sheet of document.styleSheets) {
        try {
          asPrinted(sheet.media);
          for (const rule of sheet.cssRules) if (rule instanceof CSSMediaRule) asPrinted(rule.media);
        } catch { /* another site's stylesheet can't be read */ }
      }
      const root = document.documentElement;
      const rootStyle = root.getAttribute("style");
      root.style.setProperty("width", "190mm", "important");
      // The bottom of the last words or picture on the page.
      const bottom = () => {
        const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let most = 0;
        while (words.nextNode()) {
          if (!words.currentNode.data.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(words.currentNode.parentElement.tagName)) continue;
          range.selectNodeContents(words.currentNode);
          most = Math.max(most, range.getBoundingClientRect().bottom);
        }
        for (const img of document.body.querySelectorAll("img, input")) most = Math.max(most, img.getBoundingClientRect().bottom);
        return most - document.body.getBoundingClientRect().top;
      };
      let zoom = 1;
      for (let i = 0; i < 40; i++) {
        style.textContent = css(zoom);
        const height = bottom();
        const room = (PAGE - 5) * MM;
        if (height <= room) break;
        zoom = Math.floor(Math.min(zoom - 0.01, (zoom * room) / height) * 1000) / 1000;
      }
      if (rootStyle === null) root.removeAttribute("style");
      else root.setAttribute("style", rootStyle);
      undo.forEach((f) => f());
      style.media = "print";
      return true;
    }`,
    applicationId,
  );
}

/** The pay slip as the receipt: the page itself (as one page), printed to PDF where the browser can. */
export async function savePaySlip(page: PortalPage, urls: PortalUrls, a: PaySlipFor): Promise<{ bytes: Uint8Array; ext: "pdf" | "html" }> {
  const slip = await readPaySlip(page, urls, a);
  if (!slip.transactionNo) throw new Error("the pay slip shows no payment yet");
  await page.goto(paySlipUrl(urls, a), 60_000);
  // Failing to trim it never loses the receipt: then it's saved as the site prints it.
  await printOnePage(page, a.applicationId).catch(() => false);
  if (page.savePdf) return { bytes: await page.savePdf(), ext: "pdf" };
  const html = await page.evaluate<string>("() => document.documentElement.outerHTML");
  return { bytes: new TextEncoder().encode(html), ext: "html" };
}
