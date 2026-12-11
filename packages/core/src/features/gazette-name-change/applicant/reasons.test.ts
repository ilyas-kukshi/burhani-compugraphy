import { describe, expect, it } from "vitest";
import { COMMON_REASONS } from "./reasons.js";
import { REASON_MAX, validateDetails } from "./validate.js";
import { makeDetails } from "./testing.js";

describe("common reasons", () => {
  it("are all valid reasons as they stand", () => {
    for (const reason of COMMON_REASONS) {
      expect(reason.length).toBeLessThanOrEqual(REASON_MAX);
      expect(reason).toBe(reason.toUpperCase());
      expect(validateDetails(makeDetails({ reason })).errors.reason, reason).toBeUndefined();
    }
  });

  it("are listed once each", () => {
    expect(new Set(COMMON_REASONS).size).toBe(COMMON_REASONS.length);
  });
});
