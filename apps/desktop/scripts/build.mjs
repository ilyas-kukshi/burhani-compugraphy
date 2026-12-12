#!/usr/bin/env node
// Builds the desktop app into apps/desktop/app/, the folder electron-builder packages:
//   app/main.cjs, app/preload.cjs     (main process and preload, bundled with esbuild)
//   app/dist/renderer/                 (the screens, built with Vite)
//   app/package.json                   (sharp, the one native dependency, and electron-updater are installed there)
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(here, "app");
const pkg = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const common = { bundle: true, platform: "node", format: "cjs", target: "node22", sourcemap: false, logLevel: "warning", external: ["electron", "sharp", "electron-updater"] };
await build({ ...common, entryPoints: [join(here, "src/main/index.ts")], outfile: join(out, "main.cjs") });
await build({ ...common, entryPoints: [join(here, "src/preload.ts")], outfile: join(out, "preload.cjs") });

execFileSync("npx", ["vite", "build", "--config", join(here, "vite.config.ts"), "--logLevel", "warn"], { cwd: here, stdio: "inherit", shell: process.platform === "win32" });
cpSync(join(here, "dist/renderer"), join(out, "dist/renderer"), { recursive: true });

writeFileSync(
  join(out, "package.json"),
  JSON.stringify(
    {
      name: "burhani-compugraphy",
      productName: "Burhani Compugraphy",
      version: pkg.version,
      description: "Burhani Compugraphy desktop app",
      author: "Burhani Compugraphy",
      main: "main.cjs",
      dependencies: { sharp: pkg.dependencies.sharp, "electron-updater": pkg.dependencies["electron-updater"] },
    },
    null,
    2,
  ),
);
console.log(`Built ${out}`);
