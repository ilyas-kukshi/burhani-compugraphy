import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { DistrictLocations, LocationIndex } from "@bc/contracts";

// The bundled copy of Aaple Sarkar's district → taluka → village lists (spec 0002, location lists).
const dir = resolve(process.cwd(), "packages/core/assets/locations/aaple-sarkar");
const read = <T>(name: string): T => JSON.parse(readFileSync(resolve(dir, name), "utf8")) as T;

const index = read<LocationIndex>("index.json");
const districts = index.districts.map((d) => read<DistrictLocations>(`${d.id}.json`));

const isPlace = (p: { id: unknown; name: unknown }) =>
  typeof p.id === "string" && /^\d+$/.test(p.id) && typeof p.name === "string" && p.name.length > 0 && p.name === p.name.trim();

describe("bundled Aaple Sarkar location lists", () => {
  it("records the date they were copied", () => {
    expect(index.copiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("has a file for every district in the index, and no others", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "index.json");
    expect(files.sort()).toEqual(index.districts.map((d) => `${d.id}.json`).sort());
    districts.forEach((file, i) => expect(file.district).toEqual(index.districts[i]));
  });

  it("covers all of Maharashtra's districts, with no portal placeholder", () => {
    expect(index.districts).toHaveLength(36);
    expect(index.districts.every(isPlace)).toBe(true);
    expect(index.districts.some((d) => /select/i.test(d.name))).toBe(false);
  });

  it("gives every district talukas and every taluka villages", () => {
    for (const d of districts) {
      expect(d.talukas.length, d.district.name).toBeGreaterThan(0);
      for (const t of d.talukas) {
        expect(isPlace(t), `${d.district.name} / ${t.name}`).toBe(true);
        expect(t.villages.length, `${d.district.name} / ${t.name}`).toBeGreaterThan(0);
        expect(t.villages.every(isPlace), `${d.district.name} / ${t.name}`).toBe(true);
      }
    }
  });

  it("uses each id once at each level", () => {
    const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id)).size === xs.length;
    expect(ids(index.districts)).toBe(true);
    expect(ids(districts.flatMap((d) => d.talukas))).toBe(true);
    for (const t of districts.flatMap((d) => d.talukas)) expect(ids(t.villages), t.name).toBe(true);
  });

  it("matches the size of the copy taken on 11 Dec 2026", () => {
    const talukas = districts.flatMap((d) => d.talukas);
    // Big swings mean a broken copy, not a real change in Maharashtra's map.
    expect(talukas.length).toBeGreaterThan(350);
    expect(talukas.reduce((n, t) => n + t.villages.length, 0)).toBeGreaterThan(40000);
  });
});
