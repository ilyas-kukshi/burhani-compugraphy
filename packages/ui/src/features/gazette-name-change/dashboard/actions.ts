import type { PermissionName } from "@bc/contracts";
import type { NextActionKind } from "@bc/core";

/**
 * Actions that need the operator's computer (local folders, the portal browser, receipts on disk).
 * On the website these are shown as "In the desktop app" instead of a button.
 */
const DESKTOP_ONLY: ReadonlySet<NextActionKind> = new Set<NextActionKind>([
  "link_folder",
  "relink_folder",
  "check_documents",
  "view_documents",
  "replace_scan",
  "submit_to_portal",
  "retry_automation",
  "check_portal",
  "pay",
  "view_receipt",
]);

export function isAvailable(kind: NextActionKind, desktop: boolean): boolean {
  return desktop || !DESKTOP_ONLY.has(kind);
}

/** The permission each action needs (spec 0003). Actions a role can't do aren't shown. */
const NEEDS: Record<NextActionKind, PermissionName> = {
  generate_form: "applicants.generateForm",
  link_folder: "applicants.edit",
  check_documents: "applicants.edit",
  view_documents: "applicants.view",
  relink_folder: "applicants.edit",
  replace_scan: "applicants.edit",
  edit_details: "applicants.edit",
  choose_village: "applicants.edit",
  review: "applicants.edit",
  submit_to_portal: "applicants.submit",
  retry_automation: "applicants.submit",
  check_portal: "applicants.submit",
  pay: "applicants.pay",
  view_receipt: "applicants.view",
  view_on_dgps: "applicants.view",
  file_again: "applicants.submit",
};

export const permissionFor = (kind: NextActionKind): PermissionName => NEEDS[kind];
