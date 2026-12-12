import type { PortalPage } from "../../../page.js";
import { paths, type PortalUrls } from "../portal.js";

export interface Receipt {
  bytes: Uint8Array;
  ext: "pdf" | "html";
}

/**
 * The receipt from the portal's own "Payment Receipt → Download" link (spec 0006): a PDF as it comes;
 * a page is saved as a PDF where the browser can, otherwise kept as the page.
 */
export async function downloadReceipt(page: PortalPage, urls: PortalUrls, receiptUrl: string): Promise<Receipt> {
  if (!(await page.url()).startsWith(new URL(receiptUrl).origin)) await page.goto(urls.aapleSarkar + paths.aapleHome, 60_000);
  const got = await page.evaluate<{ ok: boolean; type: string; b64: string }>(
    `async (url) => {
      const r = await fetch(url, { credentials: "include" });
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = "";
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { ok: r.ok, type: r.headers.get("content-type") || "", b64: btoa(s) };
    }`,
    receiptUrl,
  );
  if (!got.ok) throw new Error("the portal didn't give the receipt");
  const bytes = Uint8Array.from(Buffer.from(got.b64, "base64"));
  const isPdf = /pdf/i.test(got.type) || Buffer.from(bytes.subarray(0, 5)).toString() === "%PDF-";
  if (isPdf) return { bytes, ext: "pdf" };
  if (page.savePdf) {
    await page.goto(receiptUrl, 60_000);
    return { bytes: await page.savePdf(), ext: "pdf" };
  }
  return { bytes, ext: "html" };
}
