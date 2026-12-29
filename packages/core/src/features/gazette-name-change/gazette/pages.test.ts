import { describe, expect, it } from "vitest";
import { makeApplicant } from "../dashboard/testing.js";
import { countByStage, openingStage } from "../dashboard/summary.js";
import { filterApplicants } from "../dashboard/filter.js";
import { selectAllShown, selectionKind, toggleSelected } from "../dashboard/selection.js";
import { tabLabel, tabOf } from "../dashboard/tabs.js";
import { gazetteIssues, gazettePagesProblem } from "./pages.js";

const by = { id: "p1", name: "Ilyas" };
const printed = (serial: number, batch: string, made = false, seenAt = "2026-12-24T05:00:00.000Z") =>
  makeApplicant({ id: `g${serial}`, serial, stage: "published", gazette: { batch, seenAt }, ...(made ? { gazettePages: { at: "2026-12-25T05:00:00.000Z", by } } : {}) });

// Spec 0023: the example in section 1.
describe("Published and History", () => {
  const all = [printed(1, "3393", true), printed(2, "3393", true), printed(3, "3393", true), printed(4, "3393"), printed(5, "3393")];

  it("puts each published applicant in exactly one tab", () => {
    expect(filterApplicants(all, { stage: "published" }).map((a) => a.id)).toEqual(["g4", "g5"]);
    expect(filterApplicants(all, { stage: "history" }).map((a) => a.id)).toEqual(["g1", "g2", "g3"]);
    expect(countByStage(all)).toMatchObject({ all: 5, published: 2, history: 3 });
    expect(all.map(tabLabel)).toEqual(["History", "History", "History", "Published", "Published"]);
  });

  it("ignores the mark in any other stage", () => {
    expect(tabOf({ stage: "approved", gazettePages: { at: "x", by } })).toBe("approved");
  });

  it("opens on History only when every other tab is empty", () => {
    expect(openingStage(countByStage(all))).toBe("published");
    expect(openingStage(countByStage(all.slice(0, 3)))).toBe("history");
  });

  it("keeps ticks to one tab at a time", () => {
    expect([...toggleSelected(new Set(["g4"]), all[0]!, all)]).toEqual(["g1"]);
    expect([...selectAllShown(all)]).toEqual(["g4", "g5"]);
    expect(selectionKind(new Set(["g1"]), all)).toBe("history");
  });
});

describe("gazetteIssues", () => {
  it("groups by issue, highest number first, in Sr. No. order, with the earliest sighting", () => {
    const issues = gazetteIssues([printed(9, "999"), printed(3, "3393"), printed(2, "3393", false, "2026-12-23T05:00:00.000Z"), printed(8, "3390")]);
    expect(issues.map((i) => i.batch)).toEqual(["3393", "3390", "999"]);
    expect(issues[0]!.applicants.map((a) => a.serial)).toEqual([2, 3]);
    expect(issues[0]!.seenAt).toBe("2026-12-23T05:00:00.000Z");
  });
});

describe("gazettePagesProblem", () => {
  it("accepts ids and made only", () => {
    expect(gazettePagesProblem({ ids: ["a"], made: true })).toBeUndefined();
    for (const bad of [null, [], {}, { ids: [], made: true }, { ids: [1], made: true }, { ids: ["a"] }, { ids: ["a"], made: true, x: 1 }]) expect(gazettePagesProblem(bad)).toBeTruthy();
  });
});
