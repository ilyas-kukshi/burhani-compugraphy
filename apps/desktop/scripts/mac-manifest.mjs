#!/usr/bin/env node
// Writes latest-mac.json for a release (spec 0007): the Mac app reads it to update itself.
//   node scripts/mac-manifest.mjs <folder with the .zip files> <version>
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, version] = process.argv.slice(2);
if (!dir || !/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("Usage: mac-manifest.mjs <folder> <version>");
  process.exit(1);
}
const files = [];
for (const arch of ["arm64", "x64"]) {
  const name = `Burhani-Compugraphy-${version}-mac-${arch}.zip`;
  if (!readdirSync(dir).includes(name)) {
    console.error(`Missing ${name}`);
    process.exit(1);
  }
  const path = join(dir, name);
  files.push({ arch, name, size: statSync(path).size, sha512: createHash("sha512").update(readFileSync(path)).digest("base64") });
}
const manifest = { version, releaseDate: new Date().toISOString(), files };
writeFileSync(join(dir, "latest-mac.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
