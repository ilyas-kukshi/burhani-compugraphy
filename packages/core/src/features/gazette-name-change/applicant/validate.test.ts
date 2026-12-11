import { describe, expect, it } from "vitest";
import { validateDetails } from "./validate.js";
import { makeDetails } from "./testing.js";

// AC 2 and 3: a message per field for every rule; none for valid input; old ≠ new.
describe("validateDetails", () => {
  it("has no errors and nothing missing for valid, complete details", () => {
    expect(validateDetails(makeDetails())).toEqual({ errors: {}, missing: [] });
  });

  it("accepts multi-word name parts", () => {
    expect(validateDetails(makeDetails({ newName: { first: "MOHAMMED IQBAL", last: "DE SOUZA" } })).errors).toEqual({});
  });

  it.each([".", ",", "'", "-", "1", "@"])("rejects %s in a name: letters and spaces only", (ch) => {
    const { errors } = validateDetails(makeDetails({ oldName: { first: `RAVI${ch}`, last: "SHARMA" } }));
    expect(errors["oldName.first"]).toBe("Use letters and spaces only.");
  });

  it("checks every name part, old and new", () => {
    const { errors } = validateDetails(makeDetails({ oldName: { first: "A", middle: "B.", last: "C" }, newName: { first: "A", last: "D-E" } }));
    expect(Object.keys(errors).sort()).toEqual(["newName.last", "oldName.middle"]);
  });

  it("lists missing required fields without treating them as errors", () => {
    const result = validateDetails(makeDetails({ oldName: { first: "", last: "" }, newName: { first: "", last: "" }, reason: "", address: "", pincode: "", formMobile: "" }));
    expect(result.errors).toEqual({});
    expect(result.missing).toEqual(["oldName.first", "newName.first", "reason", "address", "pincode", "formMobile"]);
  });

  it("limits the address to the portal's 100 characters, showing the length", () => {
    expect(validateDetails(makeDetails({ address: "A".repeat(100) })).errors.address).toBeUndefined();
    expect(validateDetails(makeDetails({ address: "A".repeat(112) })).errors.address).toBe("The portal allows 100 characters (this is 112).");
  });

  it("limits the reason to 100 characters", () => {
    expect(validateDetails(makeDetails({ reason: "A".repeat(100) })).errors.reason).toBeUndefined();
    expect(validateDetails(makeDetails({ reason: "A".repeat(101) })).errors.reason).toBe("Keep the reason to 100 characters (this is 101).");
  });

  it("allows English characters only in the address and reason", () => {
    const { errors } = validateDetails(makeDetails({ address: "ऐरोली", reason: "विवाह" }));
    expect(errors.address).toBe("Use English characters only.");
    expect(errors.reason).toBe("Use English characters only.");
  });

  it.each(["40070", "4007081", "500708", "40070A"])("rejects pincode %s", (pincode) => {
    expect(validateDetails(makeDetails({ pincode })).errors.pincode).toBe("Enter a 6-digit Maharashtra pincode (it starts with 4).");
  });

  it.each(["987654321", "98765432101", "98765X3210"])("rejects mobile %s", (formMobile) => {
    expect(validateDetails(makeDetails({ formMobile })).errors.formMobile).toBe("Enter a 10-digit mobile number.");
  });

  it("rejects a new name identical to the old name (after normalising)", () => {
    const { errors } = validateDetails(makeDetails({ oldName: { first: "ravi", last: "verma" }, newName: { first: "RAVI ", last: "VERMA" } }));
    expect(errors["newName.first"]).toBe("The new name is the same as the old name.");
  });

  it("rejects a name part over 100 characters", () => {
    expect(validateDetails(makeDetails({ oldName: { first: "A".repeat(101), last: "B" } })).errors["oldName.first"]).toBe("Too long (the portal allows 100 characters).");
  });
});
