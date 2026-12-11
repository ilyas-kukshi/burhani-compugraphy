import type { NextActionKind } from "@bc/core";

/**
 * Actions that need the operator's computer (local folders, the portal browser, receipts on disk).
 * On the website these are shown as "In the desktop app" instead of a button.
 */
const DESKTOP_ONLY: ReadonlySet<NextActionKind> = new Set<NextActionKind>([
  "link_folder",
  "relink_folder",
  "check_documents",
  "replace_scan",
  "submit_to_portal",
  "retry_automation",
  "pay",
  "view_receipt",
]);

export function isAvailable(kind: NextActionKind, desktop: boolean): boolean {
  return desktop || !DESKTOP_ONLY.has(kind);
}
