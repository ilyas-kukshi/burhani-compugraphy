import { describe, expect, it } from "vitest";
import { normalizeDetails, normalizeText } from "./normalize.js";
import { makeDetails } from "./testing.js";

// AC 1: uppercase, trim, collapse inner spaces; applies to names, reason and address.
describe("normalizeText", () => {
  it("makes block letters, trims and collapses spaces", () => {
    expect(normalizeText("  ravi   kumar\tsharma ")).toBe("RAVI KUMAR SHARMA");
  });

  it("leaves an empty value empty", () => {
    expect(normalizeText("   ")).toBe("");
  });
});

describe("normalizeDetails", () => {
  it("normalises every name part, the reason and the address", () => {
    const d = normalizeDetails(
      makeDetails({
        oldName: { first: " ravi ", middle: "kumar", last: " de  souza" },
        newName: { first: "ravi", last: "verma " },
        reason: " for  marriage ",
        address: "flat 12,  sector 8 ",
      }),
    );
    expect(d.oldName).toEqual({ first: "RAVI", middle: "KUMAR", last: "DE SOUZA" });
    expect(d.newName).toEqual({ first: "RAVI", last: "VERMA" });
    expect(d.reason).toBe("FOR MARRIAGE");
    expect(d.address).toBe("FLAT 12, SECTOR 8");
  });

  it("drops an empty middle name instead of keeping an empty string", () => {
    expect(normalizeDetails(makeDetails({ newName: { first: "A", middle: "  ", last: "B" } })).newName).toEqual({ first: "A", last: "B" });
  });

  it("strips spaces from the pincode and mobile number", () => {
    const d = normalizeDetails(makeDetails({ pincode: " 400 708", formMobile: "98765 43210" }));
    expect(d.pincode).toBe("400708");
    expect(d.formMobile).toBe("9876543210");
  });
});
