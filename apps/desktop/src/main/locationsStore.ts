import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { LiveLists, Place } from "@bc/contracts";
import type { LocationLevel } from "@bc/core";

/**
 * The app's own copy of the portal's lists, updated by every live read (spec 0005, "Location lists").
 * Keyed by list: "district", "taluka:<districtId>", "village:<talukaId>". The screens lay these over the
 * lists bundled with the app.
 */

export const listKey = (level: LocationLevel, parentId?: string) => (level === "district" ? "district" : `${level}:${parentId}`);

export class LocationsStore {
  private cache: LiveLists | undefined;
  private pending: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly file: string) {}

  async all(): Promise<LiveLists> {
    this.cache ??= JSON.parse(await readFile(this.file, "utf8").catch(() => "{}")) as LiveLists;
    return this.cache;
  }

  /** Writes at most once a second (Refresh lists reads hundreds of lists in a row). */
  private scheduleWrite() {
    if (this.pending) return;
    this.pending = setTimeout(() => void this.flush(), 1000);
  }

  async flush(): Promise<void> {
    if (this.pending) clearTimeout(this.pending);
    this.pending = undefined;
    if (!this.cache) return;
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(this.cache));
  }

  /** Saves a live list; returns the ids that were in the previous copy and are gone now. */
  async update(level: LocationLevel, parentId: string | undefined, options: Place[], at = new Date().toISOString()): Promise<string[]> {
    const lists = await this.all();
    const key = listKey(level, parentId);
    const before = lists[key]?.options ?? [];
    lists[key] = { at, options };
    this.scheduleWrite();
    const now = new Set(options.map((o) => o.id));
    return before.filter((o) => !now.has(o.id)).map((o) => o.id);
  }
}
