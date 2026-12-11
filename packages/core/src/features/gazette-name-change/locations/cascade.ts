import type { DistrictLocations, Location, Place } from "@bc/contracts";

/** Talukas of a district, in the portal's order. */
export function talukasOf(district: DistrictLocations): Place[] {
  return district.talukas.map(({ id, name }) => ({ id, name }));
}

/** Villages of one taluka; empty if the taluka isn't in this district. */
export function villagesOf(district: DistrictLocations, talukaId: string): Place[] {
  return district.talukas.find((t) => t.id === talukaId)?.villages ?? [];
}

/** Each level depends on the one before: choosing (or clearing) a level clears everything after it. */
export function chooseDistrict(_location: Location, district: Place | undefined): Location {
  return district ? { district } : {};
}

export function chooseTaluka(location: Location, taluka: Place | undefined): Location {
  const { district } = location;
  return { ...(district ? { district } : {}), ...(taluka ? { taluka } : {}) };
}

export function chooseVillage(location: Location, village: Place | undefined): Location {
  const { district, taluka } = location;
  return { ...(district ? { district } : {}), ...(taluka ? { taluka } : {}), ...(village ? { village } : {}) };
}
