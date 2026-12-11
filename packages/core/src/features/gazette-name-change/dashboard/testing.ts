import type { ApplicantSummary } from "@bc/contracts";

let seq = 0;

/** Test helper: an applicant with sensible defaults; override what the test cares about. */
export function makeApplicant(overrides: Partial<ApplicantSummary> = {}): ApplicantSummary {
  seq += 1;
  return {
    id: `a${seq}`,
    oldName: { first: "RAVI", middle: "KUMAR", last: "SHARMA" },
    newName: { first: "RAVI", middle: "KUMAR", last: "VERMA" },
    source: "generated_form",
    stage: "preparing",
    checklist: { detailsMissing: 0, formGenerated: false, documents: { linked: false, checked: 0, total: 5 } },
    updatedAt: "2026-12-11T10:00:00.000Z",
    createdBy: { id: "u1", name: "Ilyas" },
    ...overrides,
  };
}
