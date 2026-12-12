import type { Location } from "@bc/contracts";

/** District, taluka and village are all chosen: needed before submitting (spec 0005). */
export const locationComplete = (location: Location): boolean => Boolean(location.district && location.taluka && location.village);

export const LOCATION_NEEDED = "District, taluka, village needed before submitting";

/** The selected applicants that still need a location; Submit stays disabled while any do. */
export function locationsNeeded<T extends { details: { location: Location } }>(applicants: T[]): T[] {
  return applicants.filter((a) => !locationComplete(a.details.location));
}
