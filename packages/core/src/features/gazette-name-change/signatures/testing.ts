import type { SignatureBox } from "@bc/contracts";
import type { Gray } from "./gray.js";

/** Synthetic forms for tests: a frame, some printed lines, signature labels, and scribbles. */
export const FORM = { width: 1200, height: 1700 };
export const BOXES: Array<{ box: SignatureBox; x0: number; y0: number; x1: number; y1: number }> = [
  { box: "guardian", x0: 130, y0: 700, x1: 420, y1: 790 },
  { box: "old_name", x0: 520, y0: 700, x1: 1000, y1: 790 },
  { box: "new_name", x0: 470, y0: 1150, x1: 1060, y1: 1240 },
];

/** A region that's only printed text, used to tell the layouts apart. */
export const PROBE = { x0: 100, y0: 130, x1: 1100, y1: 270 };

/** `moved`: the redrawn layout (spec 0018), where the top block is higher and the upper signatures lower. */
export function blankForm({ moved = 0 } = {}): Gray {
  const { width, height } = FORM;
  const data = new Uint8Array(width * height).fill(245);
  const g = { width, height, data };
  rect(g, 80, 130, 1120, 1480, 3); // the frame
  for (const y of [300, 330, 360]) line(g, 300, y, 1000, y, 2); // name boxes
  for (const y of [180, 215, 250]) text(g, 120, y - moved, 900); // heading and instructions
  for (let x = 540; x < 980; x += 8) dot(g, x, 760 + moved); // dotted signature line
  text(g, 540, 772 + moved, 420); // "Signature in old name"
  text(g, 150, 760 + moved, 200); // "Signature of the guardian"
  text(g, 490, 1222, 520); // "Signature in new name"
  for (const y of [420, 460]) text(g, 120, y + moved, 900); // the note
  for (const y of [900, 1300, 1340]) text(g, 120, y, 900); // other printed lines
  return g;
}

/** A pen scribble across part of a box. */
export function sign(g: Gray, box: SignatureBox, { strength = 30, boxes = BOXES } = {}): Gray {
  const b = boxes.find((x) => x.box === box)!;
  const out = { ...g, data: Uint8Array.from(g.data) };
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  let prev = { x: b.x0 + w * 0.15, y: b.y0 + h * 0.55 };
  for (let t = 0; t <= 1; t += 0.004) {
    const p = { x: b.x0 + w * (0.15 + 0.6 * t), y: b.y0 + h * (0.5 + 0.28 * Math.sin(t * 22) * Math.cos(t * 5)) };
    line(out, prev.x, prev.y, p.x, p.y, 2, strength);
    prev = p;
  }
  return out;
}

/** Turns by `degrees`, scales and shifts, like a crooked scan (nearest-neighbour). */
export function transform(g: Gray, { degrees = 0, scale = 1, dx = 0, dy = 0, paper = 245 } = {}): Gray {
  const width = Math.round(g.width * scale) + 40;
  const height = Math.round(g.height * scale) + 40;
  const data = new Uint8Array(width * height).fill(paper);
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const cx = g.width / 2;
  const cy = g.height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ox = (x - 20 - dx) / scale - cx;
      const oy = (y - 20 - dy) / scale - cy;
      const sx = Math.round(ox * cos + oy * sin + cx);
      const sy = Math.round(-ox * sin + oy * cos + cy);
      if (sx >= 0 && sy >= 0 && sx < g.width && sy < g.height) data[y * width + x] = g.data[sy * g.width + sx]!;
    }
  }
  return { width, height, data };
}

/** Washes the image out towards white, like a faint scan. */
export function faint(g: Gray, keep = 0.2): Gray {
  return { ...g, data: g.data.map((v) => Math.round(255 - (255 - v) * keep)) };
}

/** Adds scanner speckle. */
export function speckle(g: Gray, count = 400, seed = 7): Gray {
  const out = { ...g, data: Uint8Array.from(g.data) };
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < count; i++) out.data[Math.floor(rand() * out.data.length)] = 40;
  return out;
}

function set(g: Gray, x: number, y: number, v: number) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi >= 0 && yi >= 0 && xi < g.width && yi < g.height) g.data[yi * g.width + xi] = Math.min(g.data[yi * g.width + xi]!, v);
}

function line(g: Gray, x0: number, y0: number, x1: number, y1: number, thick: number, v = 20) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n;
    const y = y0 + ((y1 - y0) * k) / n;
    for (let a = 0; a < thick; a++) for (let b = 0; b < thick; b++) set(g, x + a, y + b, v);
  }
}

function rect(g: Gray, x0: number, y0: number, x1: number, y1: number, thick: number) {
  line(g, x0, y0, x1, y0, thick);
  line(g, x0, y1, x1, y1, thick);
  line(g, x0, y0, x0, y1, thick);
  line(g, x1, y0, x1, y1, thick);
}

function dot(g: Gray, x: number, y: number) {
  set(g, x, y, 20);
  set(g, x + 1, y, 20);
}

/** A row of letter-like blobs, standing in for printed text. */
function text(g: Gray, x: number, y: number, length: number) {
  for (let i = 0; i < length; i += 9) {
    line(g, x + i, y, x + i, y - 9, 1);
    line(g, x + i, y - 9, x + i + 5, y - 9, 1);
  }
}
