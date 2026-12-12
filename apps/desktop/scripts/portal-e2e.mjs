#!/usr/bin/env node
// Builds test/portal-e2e.ts and runs it in Electron (spec 0005 AC 6 inside the app's own window adapter).
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(here, ".e2e", "portal-e2e.cjs");
await build({
  entryPoints: [join(here, "test/portal-e2e.ts")],
  outfile: out,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  logLevel: "warning",
});
const electron = createRequire(import.meta.url)("electron");
const args = [out, ...(process.platform === "linux" ? ["--no-sandbox"] : [])];
const run = spawnSync(electron, args, { stdio: "inherit" });
process.exit(run.status ?? 1);
