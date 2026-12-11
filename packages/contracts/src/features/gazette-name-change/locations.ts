/**
 * District / taluka / village lists, copied from Aaple Sarkar (spec 0002, "Location lists").
 * IDs are the portal's own option values, so the automation can select them directly.
 */

export interface Place {
  id: string;
  name: string;
}

/** An applicant's chosen location. Each part is optional; a later part requires the earlier ones. */
export interface Location {
  district?: Place;
  taluka?: Place;
  village?: Place;
}

/** index.json: every district, and when the lists were copied. */
export interface LocationIndex {
  /** ISO date the copy was taken from the portal. */
  copiedOn: string;
  districts: Place[];
}

/** <districtId>.json: one district's talukas and their villages. */
export interface DistrictLocations {
  district: Place;
  talukas: Array<Place & { villages: Place[] }>;
}
