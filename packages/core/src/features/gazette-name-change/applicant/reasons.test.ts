import { describe, expect, it } from "vitest";
import { COMMON_REASONS, REASONS, isFinishedReason, suggestReasons } from "./reasons.js";
import { REASON_MAX, validateDetails } from "./validate.js";
import { makeDetails } from "./testing.js";

// Spec 0017, acceptance 6.
describe("the reasons", () => {
  it("are all valid reasons as they stand, in letters and spaces only", () => {
    for (const reason of [...REASONS, ...COMMON_REASONS]) {
      expect(reason).toMatch(/^[A-Z]+( [A-Z]+)*$/);
      expect(reason.length, reason).toBeLessThanOrEqual(REASON_MAX);
      expect(validateDetails(makeDetails({ reason })).errors.reason, reason).toBeUndefined();
    }
  });

  it("are listed once each", () => {
    expect(new Set(REASONS).size).toBe(REASONS.length);
    expect(REASONS).toHaveLength(221);
    expect(new Set(COMMON_REASONS).size).toBe(COMMON_REASONS.length);
  });

  it("include the common ones, and never say SECOND NAME", () => {
    for (const reason of COMMON_REASONS) expect(REASONS).toContain(reason);
    expect(REASONS.filter((r) => r.includes("SECOND NAME"))).toEqual([]);
  });

  it("cover a correction and a change together", () => {
    expect(REASONS).toContain("SPELL CORRECTION IN FIRST NAME AND CHANGE IN SURNAME");
    expect(REASONS).toContain("SPELL CORRECTION IN MIDDLE NAME AND SURNAME AND CHANGE IN FIRST NAME");
  });
});

describe("suggestReasons", () => {
  it("offers the common reasons for an empty field", () => {
    expect(suggestReasons("")).toEqual(COMMON_REASONS);
    expect(suggestReasons("  ")).toEqual(COMMON_REASONS);
  });

  it("puts reasons that begin with the text first, short ones before long", () => {
    expect(suggestReasons("change in f")[0]).toBe("CHANGE IN FIRST NAME");
    expect(suggestReasons("sp").slice(0, 3)).toEqual(["SPELL CORRECTION IN FIRST NAME", "SPELL CORRECTION IN MIDDLE NAME", "SPELL CORRECTION IN SURNAME"]);
    expect(suggestReasons("due to ma")[0]).toBe("DUE TO MARRIAGE");
  });

  it("carries on from a finished reason", () => {
    expect(suggestReasons("CHANGE IN FIRST NAME and change in m")[0]).toBe("CHANGE IN FIRST NAME AND CHANGE IN MIDDLE NAME");
    expect(suggestReasons("SPELL CORRECTION IN FIRST NAME and ch")[0]).toBe("SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME");
    expect(suggestReasons("SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME due to ma")[0]).toBe(
      "SPELL CORRECTION IN FIRST NAME AND CHANGE IN MIDDLE NAME DUE TO MARRIAGE",
    );
    expect(suggestReasons("CHANGE IN SURNAME as per ad")[0]).toBe("CHANGE IN SURNAME AS PER AADHAAR CARD");
    expect(suggestReasons("CHANGE IN FIRST NAME and last")[0]).toBe("CHANGE IN FIRST NAME AND SURNAME");
  });

  it("carries on from text that isn't in the list", () => {
    expect(suggestReasons("my own words and ch")[0]).toBe("MY OWN WORDS AND CHANGE IN FIRST NAME");
  });

  it("shows what can follow a finished reason, but not the reason itself", () => {
    for (const typed of ["CHANGE IN SURNAME", "CHANGE IN SURNAME "]) {
      const all = suggestReasons(typed);
      expect(all).toContain("CHANGE IN SURNAME DUE TO MARRIAGE");
      expect(all).toContain("CHANGE IN SURNAME AND SPELL CORRECTION IN FIRST NAME");
      expect(all).not.toContain("CHANGE IN SURNAME");
    }
  });

  it("doesn't offer a part, a cause or a document twice", () => {
    const carried = (typed: string) => suggestReasons(typed).filter((r) => r.startsWith(typed));
    expect(carried("CHANGE IN FIRST NAME AND ").filter((r) => r.lastIndexOf("FIRST NAME") > 10)).toEqual([]);
    expect(carried("CHANGE IN SURNAME DUE TO MARRIAGE ").filter((r) => r.split("DUE TO").length > 2)).toEqual([]);
    expect(carried("SPELL CORRECTION IN SURNAME AS PER PAN CARD ").filter((r) => r.split("AS PER").length > 2)).toEqual([]);
  });

  it("finds a reason by any of its words, or by another word for them", () => {
    expect(suggestReasons("marriage")).toContain("CHANGE IN SURNAME DUE TO MARRIAGE");
    expect(suggestReasons("last")).toEqual(expect.arrayContaining(["SPELL CORRECTION IN SURNAME", "CHANGE IN SURNAME"]));
    expect(suggestReasons("change in l")[0]).toBe("CHANGE IN SURNAME");
    expect(suggestReasons("change second")).toContain("CHANGE IN MIDDLE NAME");
    expect(suggestReasons("wedding")).toContain("DUE TO MARRIAGE");
    expect(suggestReasons("remove surname")).toContain("REMOVAL OF SURNAME");
  });

  it("never goes past the limit or repeats itself, and offers nothing when nothing fits", () => {
    const long = `${"A".repeat(40)} ${"B".repeat(30)} `;
    for (const typed of [`${long}AND CH`, "s", "CHANGE IN FIRST NAME ", "name"]) {
      const all = suggestReasons(typed);
      expect(all.length).toBeGreaterThan(0);
      expect(all.every((r) => r.length <= REASON_MAX)).toBe(true);
      expect(new Set(all).size).toBe(all.length);
    }
    expect(suggestReasons("zzz")).toEqual([]);
    expect(suggestReasons("- /")).toEqual([]);
  });
});

describe("isFinishedReason", () => {
  it("knows a reason typed in full, ready-made or carried on", () => {
    for (const typed of ["change in surname ", "CHANGE IN FIRST NAME AND CHANGE IN MIDDLE NAME", "MY OWN WORDS DUE TO MARRIAGE"]) expect(isFinishedReason(typed), typed).toBe(true);
    for (const typed of ["", "CHANGE IN SUR", "CHANGE IN SURNAME AND", "MY OWN WORDS"]) expect(isFinishedReason(typed), typed).toBe(false);
  });
});
