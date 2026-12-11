import { describe, expect, it } from "vitest";
import { formatApplicationId, normalizeApplicationId } from "./applicationId.js";

// AC 8: application IDs are grouped 5-5-5-rest for display and searchable with or without spaces.
describe("formatApplicationId", () => {
  it("groups a 22-digit portal ID as 5-5-5-rest", () => {
    expect(formatApplicationId("2651741652239600444521")).toBe("26517 41652 23960 0444521");
  });

  it("leaves short IDs grouped as far as they go", () => {
    expect(formatApplicationId("123456")).toBe("12345 6");
    expect(formatApplicationId("12345")).toBe("12345");
  });

  it("formats an ID that already contains spaces the same way", () => {
    expect(formatApplicationId("26517 41652 23960 0444521")).toBe("26517 41652 23960 0444521");
  });
});

describe("normalizeApplicationId", () => {
  it("removes all whitespace", () => {
    expect(normalizeApplicationId(" 26517 41652\t23960 0444521 ")).toBe("2651741652239600444521");
  });
});
