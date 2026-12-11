import { describe, expect, it } from "vitest";
import type { ApplicantSummary } from "@bc/contracts";
import { findDuplicate } from "./duplicates.js";
import { makeDetails } from "./testing.js";

const summary = (id: string, details = makeDetails()): ApplicantSummary => ({
  id,
  oldName: details.oldName,
  newName: details.newName,
  source: details.source,
  stage: "preparing",
  updatedAt: "2026-12-11T10:00:00.000Z",
});

// AC 5: flags an existing applicant with the same old and new name, ignoring the one being edited.
describe("findDuplicate", () => {
  it("finds an applicant with the same old and new names, ignoring case and spacing", () => {
    const existing = [summary("a"), summary("b", makeDetails({ newName: { first: "OTHER", last: "PERSON" } }))];
    const typed = makeDetails({ oldName: { first: "ravi ", middle: "kumar", last: "sharma" } });
    expect(findDuplicate(typed, existing)?.id).toBe("a");
  });

  it("ignores the applicant being edited", () => {
    expect(findDuplicate(makeDetails(), [summary("a")], "a")).toBeUndefined();
  });

  it("doesn't match when only the old name is the same", () => {
    expect(findDuplicate(makeDetails({ newName: { first: "RAVI", last: "VARMA" } }), [summary("a")])).toBeUndefined();
  });

  it("doesn't flag incomplete details with empty names", () => {
    const blank = makeDetails({ oldName: { first: "", last: "" }, newName: { first: "", last: "" } });
    expect(findDuplicate(blank, [summary("a", blank)])).toBeUndefined();
  });
});
