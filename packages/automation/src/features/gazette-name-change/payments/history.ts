import type { PortalPaymentRow } from "@bc/contracts";
import { paymentRows, type PortalTable } from "@bc/core";
import { exists, type PortalPage } from "../../../page.js";
import { PortalLoggedOut } from "../errors.js";
import { paths, sel, type PortalUrls } from "../portal.js";

/**
 * Aaple Sarkar's list of applications (logged-in home): payment date, status and receipt link per
 * application ID (spec 0006). The only source for "paid".
 */
export async function readPaymentList(page: PortalPage, urls: PortalUrls): Promise<PortalPaymentRow[]> {
  // The page can move under us (the payment site sending the window home once paid): read again once.
  try {
    return await readOnce(page, urls);
  } catch (e) {
    if (e instanceof PortalLoggedOut) throw e;
    return readOnce(page, urls);
  }
}

async function readOnce(page: PortalPage, urls: PortalUrls): Promise<PortalPaymentRow[]> {
  await page.goto(urls.aapleSarkar + paths.aapleHome, 60_000);
  if (!(await exists(page, sel.aapleLoggedIn))) throw new PortalLoggedOut();
  const table = await page.evaluate<PortalTable | null>(
    `() => {
      const t = [...document.querySelectorAll("table")].find((x) => /Application ID/i.test(x.rows[0]?.innerText ?? x.innerText));
      if (!t) return null;
      const rows = [...t.rows];
      const headers = [...rows[0].cells].map((c) => c.innerText.replace(/\\s+/g, " ").trim());
      return {
        headers,
        rows: rows.slice(1).map((r) => ({
          cells: [...r.cells].map((c) => c.innerText.replace(/\\s+/g, " ").trim()),
          links: [...r.cells].map((c) => c.querySelector("a[href]")?.href ?? null),
        })),
      };
    }`,
  );
  return table ? paymentRows(table) : [];
}
