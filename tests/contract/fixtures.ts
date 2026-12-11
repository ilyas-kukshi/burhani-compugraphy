import type { ApplicantDetails } from "@bc/contracts";
import { ROLES, type RoleDefinition } from "@bc/core";
import type { RoleId } from "@bc/contracts";

export const details = (overrides: Partial<ApplicantDetails> = {}): ApplicantDetails => ({
  source: "generated_form",
  oldName: { first: "anita", last: "desai" },
  newName: { first: "anita", middle: "suresh", last: "patil" },
  reason: "marriage",
  address: "12 shanti nagar, thane",
  pincode: "400601",
  formMobile: "",
  minor: false,
  location: {},
  ...overrides,
});

/** Staff turned into an Agent-like role: their own applicants only, no form generation. */
export const SCOPED_STAFF: Record<RoleId, RoleDefinition> = {
  ...ROLES,
  staff: { label: "Agent", permissions: { "applicants.view": "own", "applicants.create": "all", "applicants.edit": "own" } },
};
