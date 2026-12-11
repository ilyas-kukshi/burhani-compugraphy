#!/usr/bin/env node
/**
 * Enforces the dependency rules in docs/decoupling.md. Zero dependencies.
 *
 * Fails (exit 1) if any workspace:
 *  1. imports a @bc/* package it is not allowed to depend on,
 *  2. deep-imports another package's internals (@bc/core/src/... instead of @bc/core);
 *     subpaths the target package lists in its package.json "exports" are public and allowed,
 *  3. reaches outside its own folder with a relative import (../../other-app/...),
 *  4. has a feature folder importing another feature's folder,
 *  5. declares a @bc/* dependency in package.json that the rules don't allow.
 *
 * Run: npm run check:boundaries
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Who may depend on whom. Keep in sync with docs/decoupling.md. */
const ALLOWED = {
  "@bc/contracts": [],
  "@bc/core": ["@bc/contracts"],
  "@bc/api-client": ["@bc/contracts", "@bc/core"],
  "@bc/automation": ["@bc/contracts", "@bc/core"],
  "@bc/ui": ["@bc/contracts", "@bc/core", "@bc/api-client"],
  "@bc/backend": ["@bc/contracts", "@bc/core"],
  "@bc/web": ["@bc/contracts", "@bc/core", "@bc/api-client", "@bc/ui"],
  "@bc/desktop": ["@bc/contracts", "@bc/core", "@bc/api-client", "@bc/ui", "@bc/automation"],
};

const SOURCE_EXT = /\.(c|m)?(t|j)sx?$/;
const IMPORT_RE =
  /(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;

const errors = [];

function workspaces() {
  const out = [];
  for (const group of ["packages", "apps"]) {
    const base = join(ROOT, group);
    if (!existsSync(base)) continue;
    for (const name of readdirSync(base)) {
      const dir = join(base, name);
      const pkgPath = join(dir, "package.json");
      if (statSync(dir).isDirectory() && existsSync(pkgPath)) {
        out.push({ dir, pkg: JSON.parse(readFileSync(pkgPath, "utf8")) });
      }
    }
  }
  return out;
}

function walk(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (SOURCE_EXT.test(entry)) files.push(full);
  }
  return files;
}

function featureOf(file, srcDir) {
  const parts = relative(srcDir, file).split(sep);
  return parts[0] === "features" && parts.length > 2 ? parts[1] : null;
}

const all = workspaces();
/** Public subpaths per package, from package.json "exports" (e.g. "@bc/ui/tokens.css"). */
const publicSubpaths = new Map(
  all.map(({ pkg }) => [
    pkg.name,
    new Set(Object.keys(typeof pkg.exports === "object" && pkg.exports ? pkg.exports : {}).filter((k) => k !== ".").map((k) => k.replace(/^\.\//, ""))),
  ]),
);
for (const { dir, pkg } of all) {
  const name = pkg.name;
  const allowed = ALLOWED[name];
  const rel = relative(ROOT, dir);
  if (!allowed) {
    errors.push(`${rel}: package "${name}" has no entry in ALLOWED (scripts/check-boundaries.mjs)`);
    continue;
  }

  // Rule 5: declared dependencies
  const declared = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
  for (const dep of declared.filter((d) => d.startsWith("@bc/"))) {
    if (!allowed.includes(dep)) errors.push(`${rel}/package.json: "${name}" may not depend on "${dep}"`);
  }

  const srcDir = join(dir, "src");
  for (const file of walk(srcDir)) {
    const code = readFileSync(file, "utf8");
    const fileRel = relative(ROOT, file);
    const fromFeature = featureOf(file, srcDir);
    for (const m of code.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec) continue;

      if (spec.startsWith("@bc/")) {
        const [scope, pkgName, ...rest] = spec.split("/");
        const target = `${scope}/${pkgName}`;
        if (target === name) errors.push(`${fileRel}: imports its own package by name ("${spec}"); use a relative import`);
        else if (!allowed.includes(target)) errors.push(`${fileRel}: "${name}" may not import "${target}"`);
        const subpath = rest.join("/").replace(/\?.*$/, ""); // ignore bundler queries like ?url
        const exported = [...(publicSubpaths.get(target) ?? [])].some((p) => (p.endsWith("*") ? subpath.startsWith(p.slice(0, -1)) : p === subpath));
        if (rest.length && !exported) {
          errors.push(`${fileRel}: deep import "${spec}"; import from "${target}" or one of its declared exports`);
        }
        continue;
      }

      if (spec.startsWith(".")) {
        const resolved = resolve(dirname(file), spec);
        if (!resolved.startsWith(dir + sep)) {
          errors.push(`${fileRel}: relative import "${spec}" leaves ${rel}/`);
          continue;
        }
        const toFeature = featureOf(resolved + (SOURCE_EXT.test(resolved) ? "" : sep + "x.ts"), srcDir);
        if (fromFeature && toFeature && fromFeature !== toFeature) {
          errors.push(`${fileRel}: feature "${fromFeature}" imports feature "${toFeature}"`);
        }
      }
    }
  }
}

if (errors.length) {
  console.error(`Boundary check failed (${errors.length}):\n` + errors.map((e) => "  - " + e).join("\n"));
  process.exit(1);
}
console.log(`Boundary check passed (${all.length} workspaces).`);
