import type { DistrictLocations, LocationIndex } from "@bc/contracts";
import type { LocationSource } from "@bc/ui";

/** The Aaple Sarkar location lists bundled with the app, one district loaded at a time (as on the website). */
const files = import.meta.glob<{ default: unknown }>("../../../../packages/core/assets/locations/aaple-sarkar/*.json");
const file = (name: string) => files[`../../../../packages/core/assets/locations/aaple-sarkar/${name}.json`];

export const desktopLocations: LocationSource = {
  async index() {
    const load = file("index");
    return load ? ((await load()).default as LocationIndex) : undefined;
  },
  async district(id) {
    const load = file(id);
    if (!load) throw new Error(`No location list for district ${id}.`);
    return (await load()).default as DistrictLocations;
  },
};
