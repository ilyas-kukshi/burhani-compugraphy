import type { Place } from "@bc/contracts";

/**
 * Saved district / taluka / village against the portal's live list (spec 0002, "When the portal's
 * lists change"). Letter case and spacing differences match; nothing else is ever guessed.
 */
export type ListMatch = { kind: "match"; option: Place } | { kind: "missing"; options: Place[] };

export type LocationLevel = "district" | "taluka" | "village";

const plain = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

export function matchPlace(saved: Place, live: Place[]): ListMatch {
  const name = plain(saved.name);
  const sameName = live.filter((o) => plain(o.name) === name);
  const option = sameName.find((o) => o.id === saved.id) ?? (sameName.length === 1 ? sameName[0] : undefined);
  return option ? { kind: "match", option } : { kind: "missing", options: live };
}

const LEVEL_LABEL: Record<LocationLevel, string> = { district: "District", taluka: "Taluka", village: "Village" };

export function missingPlaceReason(level: LocationLevel, saved: Place, parent?: Place): string {
  return `${LEVEL_LABEL[level]} '${saved.name}' is no longer in the portal's list${parent ? ` for ${parent.name}` : ""}.`;
}
