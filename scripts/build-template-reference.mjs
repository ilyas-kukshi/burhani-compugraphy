#!/usr/bin/env node
// Builds packages/core/assets/forms/gazette-name-change/template-reference.json, the blank form's
// frame and the ink inside each signature box, used by the signature check (spec 0004).
// Run again only if the official form changes. Needs `pdftoppm` (poppler) and the repo built (npm run build).
//
//   node scripts/build-template-reference.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildReference } from "../packages/core/dist/features/gazette-name-change/signatures/check.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pdf = join(root, "packages/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf");
const out = join(root, "packages/core/assets/forms/gazette-name-change/template-reference.json");

const DPI = 200;
const scale = DPI / 72; // pixels per point

// Signature boxes on the official form, in points from the top-left (measured 12 Dec 2026).
const BOXES_PT = [
  { box: "guardian", x0: 58, y0: 355, x1: 205, y1: 388 }, // above "Signature of the Guardian" and its dots
  { box: "old_name", x0: 255, y0: 355, x1: 495, y1: 386 }, // the dotted line and "Signature in Old name…"
  { box: "new_name", x0: 230, y0: 565, x1: 520, y1: 612 }, // above "Signature in New Name/Thumb Impression…"
];

const dir = mkdtempSync(join(tmpdir(), "bc-template-"));
execFileSync("pdftoppm", ["-r", String(DPI), "-gray", "-png", "-singlefile", pdf, join(dir, "blank")]);
const { data, info } = await sharp(readFileSync(join(dir, "blank.png"))).greyscale().raw().toBuffer({ resolveWithObject: true });
const blank = { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
const reference = buildReference(
  blank,
  BOXES_PT.map((b) => ({ box: b.box, x0: b.x0 * scale, y0: b.y0 * scale, x1: b.x1 * scale, y1: b.y1 * scale })),
);
writeFileSync(out, JSON.stringify({ source: "NameChangeAppFormEng.pdf", builtAt: new Date().toISOString().slice(0, 10), dpi: DPI, ...reference }, null, 1) + "\n");
console.log(`Wrote ${out}: aspect ${reference.aspect.toFixed(4)}, boxes ${reference.boxes.map((b) => `${b.box} ${b.cols}×${b.rows}`).join(", ")}`);
