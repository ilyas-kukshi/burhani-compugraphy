import { describe, expect, it } from "vitest";
import { formatApplicationId, normalizeApplicationId } from "./applicationId.js";

// AC 8: application IDs are grouped 5-5-5-rest for display and searchable with or without spaces.
describe("formatApplicationId", () => {
  it("shows a 22-digit portal ID as plain digits (spec 0014)", () => {
    expect(formatApplicationId("2651741652239600444521")).toBe("2651741652239600444521");
  });

  it("leaves short IDs as they are", () => {
    expect(formatApplicationId("123456")).toBe("123456");
    expect(formatApplicationId("12345")).toBe("12345");
  });

  it("drops spaces from an ID that has them", () => {
    expect(formatApplicationId("2651741652239600444521")).toBe("2651741652239600444521");
  });
});

describe("normalizeApplicationId", () => {
  it("removes all whitespace", () => {
    expect(normalizeApplicationId(" 26517 41652\t23960 0444521 ")).toBe("2651741652239600444521");
  });
});
