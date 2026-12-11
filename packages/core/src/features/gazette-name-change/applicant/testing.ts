import type { ApplicantDetails } from "@bc/contracts";

/** Test helper: complete, valid details; override what the test cares about. */
export function makeDetails(overrides: Partial<ApplicantDetails> = {}): ApplicantDetails {
  return {
    source: "generated_form",
    oldName: { first: "RAVI", middle: "KUMAR", last: "SHARMA" },
    newName: { first: "RAVI", middle: "KUMAR", last: "VERMA" },
    reason: "FOR PERSONAL REASONS",
    address: "FLAT 12, SAI KRUPA CHS, SECTOR 8, AIROLI, NAVI MUMBAI",
    pincode: "400708",
    formMobile: "9876543210",
    minor: false,
    location: {},
    ...overrides,
  };
}
