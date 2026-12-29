import { existsSync } from "node:fs";
import { basename, join } from "node:path";

/**
 * The saved receipt of exactly this application (spec 0025): the last one saved for the applicant may
 * belong to an earlier application. Looks at that one, then in the folders receipts are saved to.
 */
export function savedReceipt(applicationId: string, lastSaved: string | undefined, folders: Array<string | undefined>): string | undefined {
  const names = [`receipt-${applicationId}.pdf`, `receipt-${applicationId}.html`];
  if (lastSaved && names.includes(basename(lastSaved)) && existsSync(lastSaved)) return lastSaved;
  return folders.flatMap((f) => (f ? names.map((n) => join(f, n)) : [])).find((p) => existsSync(p));
}
