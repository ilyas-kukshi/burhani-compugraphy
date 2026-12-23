import type { SignatureBox, SignatureResult } from "@bc/contracts";
import { findFrame, pointOnFrame, pointOnImage, type Frame } from "./frame.js";
import { at, inkThreshold, levels, type Gray } from "./gray.js";

/**
 * Signature check (spec 0004): is there ink in each signature box beyond what the blank form has
 * there? Presence only; whose signature it is isn't checked. Anything it can't be sure of is "unclear",
 * never "signed".
 */

/** A box as fractions of the form's frame, with the blank form's ink sampled on a grid inside it. */
export interface ReferenceBox {
  box: SignatureBox;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  cols: number;
  rows: number;
  /** Packed bits, row by row, base64: 1 where the blank form has ink (grown a little for slack). */
  mask: string;
}

export interface TemplateReference {
  /** Frame height ÷ width on the blank form. */
  aspect: number;
  boxes: ReferenceBox[];
  /** A region of printed text only, used to tell the layouts apart (spec 0018). */
  probe?: Omit<ReferenceBox, "box">;
}

export interface BoxResult {
  result: SignatureResult;
  /** Share of the box covered by ink the blank form doesn't have. */
  ink: number;
}

export interface SignatureCheck {
  /** Why every box is unclear, when the scan itself is the problem. */
  problem?: "no_form" | "wrong_shape" | "faint";
  boxes: Partial<Record<SignatureBox, BoxResult>>;
}

/** Above this share of new ink a box is signed; below EMPTY it's empty; in between, unclear. */
export const SIGNED_AT = 0.006;
export const EMPTY_BELOW = 0.0015;
const MAX_SHAPE_DIFFERENCE = 0.04;
const MIN_CONTRAST = 70;
/** Template ink is grown by this many grid cells, so small misalignments don't count as new ink. */
const SLACK = 3;
/** Grid cells per frame width (about 2 cells per point on this form). */
const GRID_PER_FRAME_WIDTH = 900;

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * Builds the reference from the blank form (run once by scripts/build-template-reference.mjs; also used
 * by tests on synthetic forms). Boxes are given in the blank form's pixels.
 */
type Rect = { x0: number; y0: number; x1: number; y1: number };

export function buildReference(blank: Gray, boxes: Array<{ box: SignatureBox } & Rect>, probe?: Rect): TemplateReference {
  const frame = findFrame(blank);
  if (!frame) throw new Error("Can't find the frame on the blank form.");
  const threshold = inkThreshold(blank);
  const frameWidth = frame.right - frame.left;
  const sample = ({ x0, y0, x1, y1 }: Rect): Omit<ReferenceBox, "box"> => {
    const a = pointOnFrame(frame, x0, y0);
    const b = pointOnFrame(frame, x1, y1);
    const cols = Math.max(8, Math.round((b.u - a.u) * GRID_PER_FRAME_WIDTH));
    const rows = Math.max(4, Math.round(((b.v - a.v) * (frame.bottom - frame.top) * GRID_PER_FRAME_WIDTH) / frameWidth));
    const ink = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const p = pointOnImage(frame, a.u + ((i + 0.5) / cols) * (b.u - a.u), a.v + ((j + 0.5) / rows) * (b.v - a.v));
        if (at(blank, p.x, p.y) < threshold) ink[j * cols + i] = 1;
      }
    }
    // Grow the ink by SLACK cells.
    const bits = new Uint8Array(Math.ceil((cols * rows) / 8));
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let near = false;
        for (let dj = -SLACK; dj <= SLACK && !near; dj++) {
          for (let di = -SLACK; di <= SLACK && !near; di++) {
            const jj = j + dj;
            const ii = i + di;
            if (jj >= 0 && ii >= 0 && jj < rows && ii < cols && ink[jj * cols + ii]) near = true;
          }
        }
        if (near) bits[(j * cols + i) >> 3]! |= 1 << ((j * cols + i) & 7);
      }
    }
    return { u0: a.u, v0: a.v, u1: b.u, v1: b.v, cols, rows, mask: toBase64(bits) };
  };
  return {
    aspect: (frame.bottom - frame.top) / frameWidth,
    boxes: boxes.map(({ box, ...rect }) => ({ box, ...sample(rect) })),
    ...(probe ? { probe: sample(probe) } : {}),
  };
}

/** How much of the scan's ink in `area` the blank form doesn't have, and how much ink there is. */
function newInk(scan: Gray, frame: Frame, threshold: number, area: Omit<ReferenceBox, "box">) {
  const mask = fromBase64(area.mask);
  let extra = 0;
  let total = 0;
  for (let j = 0; j < area.rows; j++) {
    for (let i = 0; i < area.cols; i++) {
      const k = j * area.cols + i;
      const p = pointOnImage(frame, area.u0 + ((i + 0.5) / area.cols) * (area.u1 - area.u0), area.v0 + ((j + 0.5) / area.rows) * (area.v1 - area.v0));
      if (at(scan, p.x, p.y) >= threshold) continue;
      total++;
      if (!(mask[k >> 3]! & (1 << (k & 7)))) extra++;
    }
  }
  return { extra, total };
}

/** The layout whose printed text explains the scan best; the first when there's nothing to compare. */
function matchingReference(scan: Gray, frame: Frame, references: TemplateReference | TemplateReference[]): TemplateReference {
  const all = Array.isArray(references) ? references : [references];
  const threshold = inkThreshold(scan);
  const unexplained = (r: TemplateReference) => {
    if (!r.probe) return 1;
    const { extra, total } = newInk(scan, frame, threshold, r.probe);
    return total ? extra / total : 1;
  };
  const scores = all.map(unexplained);
  return all[scores.indexOf(Math.min(...scores))]!;
}

export function checkSignatures(scan: Gray, references: TemplateReference | TemplateReference[], wanted: SignatureBox[]): SignatureCheck {
  const unclear = (problem: NonNullable<SignatureCheck["problem"]>): SignatureCheck => ({
    problem,
    boxes: Object.fromEntries(wanted.map((b) => [b, { result: "unclear", ink: 0 }])),
  });
  const { paper, ink } = levels(scan);
  if (paper - ink < MIN_CONTRAST) return unclear("faint");
  const frame: Frame | undefined = findFrame(scan);
  if (!frame) return unclear("no_form");
  const reference = matchingReference(scan, frame, references);
  const aspect = (frame.bottom - frame.top) / (frame.right - frame.left);
  if (Math.abs(aspect / reference.aspect - 1) > MAX_SHAPE_DIFFERENCE) return unclear("wrong_shape");

  const threshold = inkThreshold(scan);
  const boxes: SignatureCheck["boxes"] = {};
  for (const name of wanted) {
    const ref = reference.boxes.find((b) => b.box === name);
    if (!ref) {
      boxes[name] = { result: "unclear", ink: 0 };
      continue;
    }
    const { extra } = newInk(scan, frame, threshold, ref);
    const share = extra / (ref.cols * ref.rows);
    boxes[name] = { result: share >= SIGNED_AT ? "signed" : share < EMPTY_BELOW ? "empty" : "unclear", ink: share };
  }
  return { boxes };
}

/** The image area of a box on a scan, for showing it cropped to the operator. */
export function boxOnScan(scan: Gray, references: TemplateReference | TemplateReference[], box: SignatureBox): { x: number; y: number; width: number; height: number } | undefined {
  const frame = findFrame(scan);
  if (!frame) return undefined;
  const ref = matchingReference(scan, frame, references).boxes.find((b) => b.box === box);
  if (!ref) return undefined;
  const corners = [pointOnImage(frame, ref.u0, ref.v0), pointOnImage(frame, ref.u1, ref.v0), pointOnImage(frame, ref.u0, ref.v1), pointOnImage(frame, ref.u1, ref.v1)];
  const x = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))));
  const y = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))));
  const x1 = Math.min(scan.width, Math.ceil(Math.max(...corners.map((c) => c.x))));
  const y1 = Math.min(scan.height, Math.ceil(Math.max(...corners.map((c) => c.y))));
  return { x, y, width: x1 - x, height: y1 - y };
}
