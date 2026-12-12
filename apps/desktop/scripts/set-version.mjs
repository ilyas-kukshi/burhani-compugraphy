#!/usr/bin/env node
// Sets the desktop app's version before a build (spec 0007): 0.1.<n>, n = the workflow's run number.
//   node scripts/set-version.mjs 42   →   0.1.42
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const n = process.argv[2];
if (!/^\d+$/.test(n ?? "")) {
  console.error("Usage: set-version.mjs <build number>");
  process.exit(1);
}
const file = join(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
const pkg = JSON.parse(readFileSync(file, "utf8"));
pkg.version = `0.1.${n}`;
writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(pkg.version);
