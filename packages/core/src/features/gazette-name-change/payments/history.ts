import type { PortalPaymentRow } from "@bc/contracts";

/**
 * Aaple Sarkar's list of applications (logged-in home, "Your transaction history"), as read from the
 * page: the header names, and each row's cells with the link in each cell if any. Columns are found by
 * their header, not their position.
 */
export interface PortalTable {
  headers: string[];
  rows: Array<{ cells: string[]; links: Array<string | null> }>;
}

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const col = (headers: string[], name: RegExp) => headers.findIndex((h) => name.test(h.replace(/\s+/g, " ").trim()));

export function paymentRows(table: PortalTable): PortalPaymentRow[] {
  const id = col(table.headers, /^application id$/i);
  if (id < 0) return [];
  const service = col(table.headers, /^service name$/i);
  const paid = col(table.headers, /^payment date$/i);
  const status = col(table.headers, /^current status$/i);
  const receipt = col(table.headers, /^payment receipt$/i);
  const out: PortalPaymentRow[] = [];
  for (const row of table.rows) {
    const applicationId = (row.cells[id] ?? "").replace(/\s/g, "");
    if (!/^\d{6,30}$/.test(applicationId)) continue;
    const paidOn = paid >= 0 ? (row.cells[paid] ?? "").trim() : "";
    const link = receipt >= 0 ? row.links[receipt] : null;
    out.push({
      applicationId,
      ...(service >= 0 && row.cells[service]?.trim() ? { service: row.cells[service]!.trim() } : {}),
      ...(DATE.test(paidOn) ? { paidOn } : {}),
      ...(status >= 0 && row.cells[status]?.trim() ? { status: row.cells[status]!.trim() } : {}),
      ...(link && /^https?:\/\//.test(link) ? { receiptUrl: link } : {}),
    });
  }
  return out;
}

/** The portal's payment for this application, if it shows one. */
export function paymentFor(rows: PortalPaymentRow[], applicationId: string): PortalPaymentRow | undefined {
  return rows.find((r) => r.applicationId === applicationId && r.paidOn);
}

export const isPortalDate = (s: unknown): s is string => {
  if (typeof s !== "string") return false;
  const m = DATE.exec(s);
  if (!m) return false;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCDate() === d && date.getUTCMonth() === mo - 1 && y >= 2020;
};
