import type { DistrictLocations, LocationIndex } from "@bc/contracts";
import type { LocationSource } from "./LocationPicker";

const INDEX: LocationIndex = {
  copiedOn: "2026-12-11",
  districts: [
    { id: "517", name: "Thane" },
    { id: "521", name: "Pune" },
  ],
};

const DISTRICTS: Record<string, DistrictLocations> = {
  "517": {
    district: { id: "517", name: "Thane" },
    talukas: [
      { id: "4201", name: "Thane", villages: [{ id: "1", name: "Airoli" }, { id: "2", name: "Kalwa" }, { id: "3", name: "Koparkhairne" }] },
      { id: "4202", name: "Kalyan", villages: [{ id: "4", name: "Titwala" }] },
    ],
  },
  "521": {
    district: { id: "521", name: "Pune" },
    talukas: [{ id: "4301", name: "Ambegaon", villages: [{ id: "5", name: "Adivare" }] }],
  },
};

/** Location lists for tests: Thane and Pune only. */
export const testLocations: LocationSource = {
  index: async () => INDEX,
  district: async (id) => {
    const found = DISTRICTS[id];
    if (!found) throw new Error(`No district ${id}`);
    return found;
  },
};

export const noLocations: LocationSource = { index: async () => undefined, district: async () => Promise.reject(new Error("none")) };
