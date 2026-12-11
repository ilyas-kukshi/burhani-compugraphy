import type { ApplicantDetails } from "@bc/contracts";
import { normalizeDetails } from "./normalize.js";

export type DetailField =
  | "oldName.first"
  | "oldName.middle"
  | "oldName.last"
  | "newName.first"
  | "newName.middle"
  | "newName.last"
  | "reason"
  | "address"
  | "pincode"
  | "formMobile";

export interface DetailsCheck {
  /** Values that are filled in but invalid: these block saving. */
  errors: Partial<Record<DetailField, string>>;
  /** Required values still empty, in form order: these can be saved and show in the Preparing checklist. */
  missing: DetailField[];
}

export const ADDRESS_MAX = 100; // portal limit
export const REASON_MAX = 100; // our limit: a reason is one line in practice (the portal allows 500)
const NAME_PART_MAX = 100; // portal limit

const LETTERS_AND_SPACES = /^[A-Z ]+$/;
const ENGLISH = /^[\x20-\x7E]*$/; // printable ASCII: the form is filled in English
const PINCODE = /^4\d{5}$/; // Maharashtra
const MOBILE = /^\d{10}$/;

const REQUIRED: DetailField[] = ["oldName.first", "newName.first", "reason", "address", "pincode"]; // the form mobile is optional

function valueOf(d: ApplicantDetails, field: DetailField): string {
  switch (field) {
    case "oldName.first": return d.oldName.first;
    case "oldName.middle": return d.oldName.middle ?? "";
    case "oldName.last": return d.oldName.last;
    case "newName.first": return d.newName.first;
    case "newName.middle": return d.newName.middle ?? "";
    case "newName.last": return d.newName.last;
    default: return d[field];
  }
}

const sameName = (d: ApplicantDetails) =>
  d.oldName.first !== "" &&
  d.oldName.first === d.newName.first &&
  (d.oldName.middle ?? "") === (d.newName.middle ?? "") &&
  d.oldName.last === d.newName.last;

/** Checks details against the portal's rules (spec 0002, "What is entered"). Normalises first. */
export function validateDetails(input: ApplicantDetails): DetailsCheck {
  const d = normalizeDetails(input);
  const errors: DetailsCheck["errors"] = {};
  const nameFields: DetailField[] = ["oldName.first", "oldName.middle", "oldName.last", "newName.first", "newName.middle", "newName.last"];

  for (const field of nameFields) {
    const value = valueOf(d, field);
    if (!value) continue;
    if (!LETTERS_AND_SPACES.test(value)) errors[field] = "Use letters and spaces only.";
    else if (value.length > NAME_PART_MAX) errors[field] = "Too long (the portal allows 100 characters).";
  }

  if (d.reason && !ENGLISH.test(d.reason)) errors.reason = "Use English characters only.";
  else if (d.reason.length > REASON_MAX) errors.reason = `Keep the reason to ${REASON_MAX} characters (this is ${d.reason.length}).`;

  if (d.address && !ENGLISH.test(d.address)) errors.address = "Use English characters only.";
  else if (d.address.length > ADDRESS_MAX) errors.address = `The portal allows ${ADDRESS_MAX} characters (this is ${d.address.length}).`;

  if (d.pincode && !PINCODE.test(d.pincode)) errors.pincode = "Enter a 6-digit Maharashtra pincode (it starts with 4).";
  if (d.formMobile && !MOBILE.test(d.formMobile)) errors.formMobile = "Enter a 10-digit mobile number.";

  if (!errors["newName.first"] && sameName(d)) errors["newName.first"] = "The new name is the same as the old name.";

  const missing = REQUIRED.filter((field) => valueOf(d, field) === "");
  return { errors, missing };
}

export const isValid = (check: DetailsCheck) => Object.keys(check.errors).length === 0;
export const isComplete = (check: DetailsCheck) => isValid(check) && check.missing.length === 0;
