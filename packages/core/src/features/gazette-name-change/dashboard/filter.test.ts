import { describe, expect, it } from "vitest";
import { filterApplicants } from "./filter.js";
import { makeApplicant } from "./testing.js";

const ravi = makeApplicant({
  oldName: { first: "RAVI", middle: "KUMAR", last: "SHARMA" },
  newName: { first: "RAVI", middle: "KUMAR", last: "VERMA" },
  stage: "submitted",
  source: "generated_form",
  applicationId: "2651741652239600444521",
  batchId: "b1",
});
const anita = makeApplicant({
  oldName: { first: "ANITA", last: "DESAI" },
  newName: { first: "ANITA", middle: "SURESH", last: "PATIL" },
  stage: "paid",
  source: "handwritten_form",
  batchId: "b2",
});
const salim = makeApplicant({
  oldName: { first: "SALIM", last: "SHAIKH" },
  newName: { first: "SALIM", middle: "AHMED", last: "SHAIKH" },
  stage: "submitted",
  source: "agent_typed_form",
});
const all = [ravi, anita, salim];
const ids = (list: { id: string }[]) => list.map((a) => a.id);

// AC 3: search matches old name, new name (case-insensitive, any part) and application ID (ignoring spaces),
// Spec 0022: within the selected stage, or across all stages when asked.
describe("filterApplicants: search", () => {
  it("returns everyone for an empty or blank query", () => {
    expect(ids(filterApplicants(all, { query: "" }))).toEqual(ids(all));
    expect(ids(filterApplicants(all, { query: "   " }))).toEqual(ids(all));
  });

  it("matches any part of the old name, case-insensitively", () => {
    expect(ids(filterApplicants(all, { query: "sharma" }))).toEqual([ravi.id]);
    expect(ids(filterApplicants(all, { query: "desai" }))).toEqual([anita.id]);
  });

  it("matches any part of the new name", () => {
    expect(ids(filterApplicants(all, { query: "Patil" }))).toEqual([anita.id]);
  });

  it("matches across name parts", () => {
    expect(ids(filterApplicants(all, { query: "kumar verma" }))).toEqual([ravi.id]);
  });

  it("matches the application ID with or without spaces", () => {
    expect(ids(filterApplicants(all, { query: "0444521" }))).toEqual([ravi.id]);
    expect(ids(filterApplicants(all, { query: "26517 41652" }))).toEqual([ravi.id]);
  });

  it("searches only the selected stage", () => {
    expect(ids(filterApplicants(all, { query: "anita", stage: "submitted" }))).toEqual([]);
    expect(ids(filterApplicants(all, { query: "anita", stage: "paid" }))).toEqual([anita.id]);
  });

  it("searches across all stages when asked, ignoring the selected stage", () => {
    expect(ids(filterApplicants(all, { query: "anita", stage: "submitted", allStages: true }))).toEqual([anita.id]);
  });

  it("applies the stage again when the search is blank", () => {
    expect(ids(filterApplicants(all, { query: "  ", stage: "paid", allStages: true }))).toEqual([anita.id]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterApplicants(all, { query: "zzz" })).toEqual([]);
  });
});

// AC 4: stage, source and batch filters combine (AND).
describe("filterApplicants: filters", () => {
  it("filters by stage", () => {
    expect(ids(filterApplicants(all, { stage: "submitted" }))).toEqual([ravi.id, salim.id]);
  });

  it("filters by source", () => {
    expect(ids(filterApplicants(all, { source: "handwritten_form" }))).toEqual([anita.id]);
  });

  it("filters by batch", () => {
    expect(ids(filterApplicants(all, { batchId: "b2" }))).toEqual([anita.id]);
    expect(ids(filterApplicants(all, { batchId: "all" }))).toEqual(ids(all));
  });

  it("combines all filters with AND", () => {
    expect(ids(filterApplicants(all, { stage: "submitted", source: "agent_typed_form" }))).toEqual([salim.id]);
    expect(filterApplicants(all, { stage: "submitted", batchId: "b2" })).toEqual([]);
    expect(ids(filterApplicants(all, { source: "generated_form", query: "ravi" }))).toEqual([ravi.id]);
  });
});
