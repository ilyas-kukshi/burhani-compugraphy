import { pageText, type PortalPage } from "../../page.js";

/**
 * Whether the window shows this application's payment summary: the right page with the right ID (spec
 * 0028). The fee isn't checked: the government changes it (₹500 until Dec 2026, ₹700 from Jan 2027), and
 * the operator sees the amount before paying.
 */
export async function showsSummary(page: PortalPage, applicationId: string): Promise<boolean> {
  if (!(await page.url()).includes("/MakePayment/Summary")) return false;
  return (await pageText(page)).replace(/\s/g, "").includes(applicationId);
}
