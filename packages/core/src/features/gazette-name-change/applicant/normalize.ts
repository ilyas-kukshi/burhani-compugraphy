import type { ApplicantDetails, PersonName } from "@bc/contracts";

/** Block letters, trimmed, with runs of whitespace collapsed to one space (the form asks for BLOCK LETTERS). */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function normalizeName(name: PersonName): PersonName {
  const middle = normalizeText(name.middle ?? "");
  return { first: normalizeText(name.first), ...(middle ? { middle } : {}), last: normalizeText(name.last) };
}

const digitsOnly = (value: string) => value.replace(/\s+/g, "");

/** Normalises everything the operator typed, as it's stored and printed. */
export function normalizeDetails(details: ApplicantDetails): ApplicantDetails {
  return {
    ...details,
    oldName: normalizeName(details.oldName),
    newName: normalizeName(details.newName),
    reason: normalizeText(details.reason),
    address: normalizeText(details.address),
    pincode: digitsOnly(details.pincode),
    formMobile: digitsOnly(details.formMobile),
  };
}
