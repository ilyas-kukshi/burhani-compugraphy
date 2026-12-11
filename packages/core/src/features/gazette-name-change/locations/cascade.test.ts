import { describe, expect, it } from "vitest";
import type { DistrictLocations } from "@bc/contracts";
import { chooseDistrict, chooseTaluka, chooseVillage, talukasOf, villagesOf } from "./cascade.js";

const thane: DistrictLocations = {
  district: { id: "517", name: "Thane" },
  talukas: [
    { id: "4201", name: "Thane", villages: [{ id: "1", name: "Airoli" }, { id: "2", name: "Kalwa" }] },
    { id: "4202", name: "Kalyan", villages: [{ id: "3", name: "Titwala" }] },
  ],
};

// AC 8: talukas of the chosen district, villages of the chosen taluka; changing district clears
// taluka and village; all three may be empty.
describe("location cascade", () => {
  it("offers exactly the chosen district's talukas and the chosen taluka's villages", () => {
    expect(talukasOf(thane).map((t) => t.name)).toEqual(["Thane", "Kalyan"]);
    expect(villagesOf(thane, "4201").map((v) => v.name)).toEqual(["Airoli", "Kalwa"]);
    expect(villagesOf(thane, "4202").map((v) => v.name)).toEqual(["Titwala"]);
    expect(villagesOf(thane, "nope")).toEqual([]);
  });

  it("choosing a district clears the taluka and village", () => {
    const full = { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" }, village: { id: "1", name: "Airoli" } };
    expect(chooseDistrict(full, { id: "521", name: "Pune" })).toEqual({ district: { id: "521", name: "Pune" } });
  });

  it("choosing a taluka keeps the district and clears the village", () => {
    const full = { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" }, village: { id: "1", name: "Airoli" } };
    expect(chooseTaluka(full, { id: "4202", name: "Kalyan" })).toEqual({ district: { id: "517", name: "Thane" }, taluka: { id: "4202", name: "Kalyan" } });
  });

  it("choosing a village keeps the district and taluka", () => {
    const loc = { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" } };
    expect(chooseVillage(loc, { id: "2", name: "Kalwa" })).toEqual({ ...loc, village: { id: "2", name: "Kalwa" } });
  });

  it("clearing a level clears everything after it; all may be empty", () => {
    const full = { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" }, village: { id: "1", name: "Airoli" } };
    expect(chooseDistrict(full, undefined)).toEqual({});
    expect(chooseTaluka(full, undefined)).toEqual({ district: { id: "517", name: "Thane" } });
    expect(chooseVillage(full, undefined)).toEqual({ district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" } });
  });
});
