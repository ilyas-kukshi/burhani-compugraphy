#!/usr/bin/env node
// Builds template-reference.json (the official blank form) and template-reference-redrawn.json (the
// app's layout, spec 0018) in packages/core/assets/forms/gazette-name-change: each blank form's frame,
// the ink inside each signature box and in a printed region, used by the signature check (spec 0004).
// Run again only if the official form or the redrawn layout changes. Needs `pdftoppm` (poppler) and the repo built (npm run build).
//
//   node scripts/build-template-reference.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { TABLE_GROW } from "../packages/core/dist/features/gazette-name-change/form/fields.js";
import { renderBlankForm } from "../packages/core/dist/features/gazette-name-change/form/render.js";
import { buildReference } from "../packages/core/dist/features/gazette-name-change/signatures/check.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pdf = join(root, "packages/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf");
const assets = join(root, "packages/core/assets/forms/gazette-name-change");

const DPI = 200;
const scale = DPI / 72; // pixels per point

// Signature boxes on the official form, in points from the top-left (measured 12 Dec 2026).
const BOXES_PT = [
  { box: "guardian", x0: 58, y0: 355, x1: 205, y1: 388 }, // above "Signature of the Guardian" and its dots
  { box: "old_name", x0: 255, y0: 355, x1: 495, y1: 386 }, // the dotted line and "Signature in Old name…"
  { box: "new_name", x0: 230, y0: 565, x1: 520, y1: 612 }, // above "Signature in New Name/Thumb Impression…"
];

// Printed text only (heading and instructions), where the two layouts differ.
const PROBE_PT = { x0: 58, y0: 100, x1: 512, y1: 282 };

const inPixels = ({ x0, y0, x1, y1, ...rest }) => ({ ...rest, x0: x0 * scale, y0: y0 * scale, x1: x1 * scale, y1: y1 * scale });

async function build(source, pdfPath, boxes, name) {
  const dir = mkdtempSync(join(tmpdir(), "bc-template-"));
  execFileSync("pdftoppm", ["-r", String(DPI), "-gray", "-png", "-singlefile", pdfPath, join(dir, "blank")]);
  const { data, info } = await sharp(readFileSync(join(dir, "blank.png"))).greyscale().raw().toBuffer({ resolveWithObject: true });
  const blank = { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
  const reference = buildReference(blank, boxes.map(inPixels), inPixels(PROBE_PT));
  const out = join(assets, name);
  writeFileSync(out, JSON.stringify({ source, builtAt: new Date().toISOString().slice(0, 10), dpi: DPI, ...reference }, null, 1) + "\n");
  console.log(`Wrote ${out}: aspect ${reference.aspect.toFixed(4)}, boxes ${reference.boxes.map((b) => `${b.box} ${b.cols}×${b.rows}`).join(", ")}`);
}

await build("NameChangeAppFormEng.pdf", pdf, BOXES_PT, "template-reference.json");

const redrawn = join(mkdtempSync(join(tmpdir(), "bc-redrawn-")), "redrawn.pdf");
writeFileSync(redrawn, await renderBlankForm(new Uint8Array(readFileSync(pdf))));
// The guardian and old-name boxes sit lower in the redrawn layout.
const moved = BOXES_PT.map((b) => (b.box === "new_name" ? b : { ...b, y0: b.y0 + TABLE_GROW, y1: b.y1 + TABLE_GROW }));
await build("NameChangeAppFormEng.pdf, redrawn (spec 0018)", redrawn, moved, "template-reference-redrawn.json");
