#!/usr/bin/env node
// Splits a full Aaple Sarkar location copy into the files the apps load:
//   packages/core/assets/locations/aaple-sarkar/index.json      { copiedOn, districts: [{ id, name }] }
//   packages/core/assets/locations/aaple-sarkar/<districtId>.json { district, talukas: [{ id, name, villages }] }
//
// Input: the JSON the copy produces — { copiedOn, districts: [{ district, talukas }] }.
// Usage: node scripts/split-locations.mjs <copy.json>
// Portal order is kept, so our lists match the portal's dropdowns. One place per line keeps
// refresh diffs readable.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/split-locations.mjs <copy.json>");
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "packages/core/assets/locations/aaple-sarkar");
const copy = JSON.parse(readFileSync(input, "utf8"));

const place = (p) => ({ id: String(p.id).trim(), name: String(p.name).replace(/\s+/g, " ").trim() });
const line = (p) => JSON.stringify(place(p));

if (!/^\d{4}-\d{2}-\d{2}$/.test(copy.copiedOn ?? "")) throw new Error("copiedOn must be a YYYY-MM-DD date.");
if (!Array.isArray(copy.districts) || copy.districts.length === 0) throw new Error("No districts in the copy.");

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith(".json")) rmSync(join(out, f));

let talukas = 0;
let villages = 0;
for (const d of copy.districts) {
  const district = place(d.district);
  const body = d.talukas
    .map((t) => {
      talukas++;
      villages += t.villages.length;
      const head = line(t).slice(0, -1);
      const list = t.villages.map((v) => `        ${line(v)}`).join(",\n");
      return `    ${head},"villages":[\n${list}\n    ]}`;
    })
    .join(",\n");
  writeFileSync(join(out, `${district.id}.json`), `{\n  "district": ${line(district)},\n  "talukas": [\n${body}\n  ]\n}\n`);
}

const index = {
  copiedOn: copy.copiedOn,
  districts: copy.districts.map((d) => place(d.district)),
};
writeFileSync(
  join(out, "index.json"),
  `{\n  "copiedOn": ${JSON.stringify(index.copiedOn)},\n  "districts": [\n${index.districts.map((d) => `    ${JSON.stringify(d)}`).join(",\n")}\n  ]\n}\n`,
);

console.log(`Wrote ${index.districts.length} districts, ${talukas} talukas, ${villages} villages to ${out}`);
