import type { DistrictLocations, LiveLists, LocationIndex } from "@bc/contracts";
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

/**
 * The bundled lists with the portal's live lists laid over them (spec 0005): every list the app read
 * from the portal while submitting, or with Refresh lists, replaces the bundled one.
 */
export function withLiveLists(live: () => Promise<LiveLists>): LocationSource {
  return {
    async index() {
      const [bundled, lists] = await Promise.all([desktopLocations.index(), live().catch(() => ({}) as LiveLists)]);
      const districts = lists.district?.options;
      if (!districts) return bundled;
      return { copiedOn: lists.district!.at.slice(0, 10), districts };
    },
    async district(id) {
      const lists = await live().catch(() => ({}) as LiveLists);
      const bundled = await desktopLocations.district(id).catch(() => undefined);
      const name = lists.district?.options.find((d) => d.id === id)?.name ?? bundled?.district.name ?? id;
      const talukas = lists[`taluka:${id}`]?.options ?? bundled?.talukas.map(({ id: tid, name: tname }) => ({ id: tid, name: tname })) ?? [];
      return {
        district: { id, name },
        talukas: talukas.map((t) => ({
          ...t,
          villages: lists[`village:${t.id}`]?.options ?? bundled?.talukas.find((b) => b.id === t.id)?.villages ?? [],
        })),
      };
    },
  };
}
