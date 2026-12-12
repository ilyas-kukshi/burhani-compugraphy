#!/usr/bin/env node
// Builds test/updater-e2e.ts and runs it with Node (Mac only; spec 0007 AC 4-6).
//   node scripts/updater-e2e.mjs <release folder> <version>
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(here, ".e2e", "updater-e2e.cjs");
await build({ entryPoints: [join(here, "test/updater-e2e.ts")], outfile: out, bundle: true, platform: "node", format: "cjs", target: "node22", logLevel: "warning" });
const run = spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: "inherit", cwd: here });
process.exit(run.status ?? 1);
