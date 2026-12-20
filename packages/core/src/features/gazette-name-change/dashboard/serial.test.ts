import { describe, expect, it } from "vitest";
import type { ApplicantSummary } from "@bc/contracts";
import { formatApplicationId } from "./applicationId.js";
import { filterApplicants } from "./filter.js";
import { formatSerial, serialFromQuery } from "./serial.js";

// Spec 0014.
describe("Sr. No. and numbers", () => {
  it("shows Sr. No. with the Gazz prefix and reads it back from a search", () => {
    expect(formatSerial(128)).toBe("Gazz-128");
    for (const q of ["Gazz-128", "gazz128", "GAZZ 128", "128", " 128 "]) expect(serialFromQuery(q)).toBe(128);
    for (const q of ["Gazz-", "sana", "12a"]) expect(serialFromQuery(q)).toBeUndefined();
  });
  it("shows the application number without spaces", () => {
    expect(formatApplicationId("26519 90042 23960 0379050")).toBe("2651990042239600379050");
    expect(formatApplicationId("2651990042239600379050")).toBe("2651990042239600379050");
  });
  it("finds applicants by Sr. No. and by registration number", () => {
    const a = (id: string, serial: number, reg?: string) =>
      ({ id, serial, stage: "approved", source: "generated_form", oldName: { first: "SANA", last: "SHAIKH" }, newName: { first: "SANA", last: "KHAN" }, ...(reg ? { dgps: { outcome: "approved", registrationNumber: reg, checkedAt: "x" } } : {}) }) as unknown as ApplicantSummary;
    const list = [a("a", 128, "M-26489296"), a("b", 12), a("c", 1280)];
    expect(filterApplicants(list, { query: "Gazz-128" }).map((x) => x.id)).toEqual(["a"]);
    expect(filterApplicants(list, { query: "12" }).map((x) => x.id)).toEqual(["b"]);
    expect(filterApplicants(list, { query: "m-26489296" }).map((x) => x.id)).toEqual(["a"]);
  });
});
