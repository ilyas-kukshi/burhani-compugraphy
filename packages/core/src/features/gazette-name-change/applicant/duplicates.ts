import type { ApplicantDetails, ApplicantSummary, PersonName } from "@bc/contracts";
import { normalizeName } from "./normalize.js";

const key = (n: PersonName) => {
  const { first, middle = "", last } = normalizeName(n);
  return `${first}|${middle}|${last}`;
};

/** An existing applicant with the same old and new names (a warning, never a block). */
export function findDuplicate(details: ApplicantDetails, existing: ApplicantSummary[], editingId?: string): ApplicantSummary | undefined {
  const oldKey = key(details.oldName);
  const newKey = key(details.newName);
  if (oldKey === "||" || newKey === "||") return undefined;
  return existing.find((a) => a.id !== editingId && key(a.oldName) === oldKey && key(a.newName) === newKey);
}
