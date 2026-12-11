import { inkThreshold, shrink, type Gray } from "./gray.js";

/**
 * Finds the printed frame around the form on a scan or photo (spec 0004, signatures): the angle the
 * page is turned by, and the frame's outer lines measured along and across that angle. Works on a
 * shrunken copy for speed; positions are returned in the original image's pixels.
 */
export interface Frame {
  /** Radians; positive when the page is turned clockwise on the scan. */
  angle: number;
  /** Along the rotated axes: c = x cos θ + y sin θ, r = y cos θ − x sin θ. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const DEG = Math.PI / 180;
const WORK_WIDTH = 700;

/** The first and last lines at least `minLength` long, if they're at least `minSpan` apart. */
function outerLines(hist: Float64Array, minLength: number, minSpan: number): [number, number] | undefined {
  let first = -1;
  let last = -1;
  for (let i = 0; i < hist.length; i++) {
    if (hist[i]! >= minLength) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first < 0 || last - first < minSpan ? undefined : [first, last];
}

export function findFrame(image: Gray, { maxAngleDeg = 5 } = {}): Frame | undefined {
  const factor = Math.max(1, Math.floor(image.width / WORK_WIDTH));
  const g = shrink(image, factor);
  const threshold = inkThreshold(g);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      if (g.data[y * g.width + x]! < threshold) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  if (xs.length < 100) return undefined;

  const size = Math.ceil(Math.hypot(g.width, g.height)) + 2;
  const offset = Math.ceil(size / 2);
  const project = (angle: number, across: boolean) => {
    const hist = new Float64Array(size * 2);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i < xs.length; i++) {
      const v = across ? xs[i]! * cos + ys[i]! * sin : ys[i]! * cos - xs[i]! * sin;
      hist[Math.round(v) + offset]!++;
    }
    return hist;
  };

  // The angle at which horizontal lines line up best: sharpest row projection.
  let best = { angle: 0, score: -1 };
  for (let a = -maxAngleDeg; a <= maxAngleDeg + 1e-9; a += 0.1) {
    const hist = project(a * DEG, false);
    let score = 0;
    for (let i = 0; i < hist.length; i++) score += hist[i]! * hist[i]!;
    if (score > best.score) best = { angle: a * DEG, score };
  }

  const rows = project(best.angle, false);
  const cols = project(best.angle, true);
  const vertical = outerLines(rows, g.width * 0.5, g.height * 0.4);
  const horizontal = outerLines(cols, g.height * 0.5, g.width * 0.4);
  if (!vertical || !horizontal) return undefined;
  return {
    angle: best.angle,
    top: (vertical[0] - offset) * factor,
    bottom: (vertical[1] - offset) * factor,
    left: (horizontal[0] - offset) * factor,
    right: (horizontal[1] - offset) * factor,
  };
}

/** Where a point given as fractions of the frame (u across, v down) lands on the image. */
export function pointOnImage(frame: Frame, u: number, v: number): { x: number; y: number } {
  const c = frame.left + u * (frame.right - frame.left);
  const r = frame.top + v * (frame.bottom - frame.top);
  const cos = Math.cos(frame.angle);
  const sin = Math.sin(frame.angle);
  return { x: c * cos - r * sin, y: c * sin + r * cos };
}

/** The reverse: an image point as fractions of the frame. */
export function pointOnFrame(frame: Frame, x: number, y: number): { u: number; v: number } {
  const cos = Math.cos(frame.angle);
  const sin = Math.sin(frame.angle);
  const c = x * cos + y * sin;
  const r = y * cos - x * sin;
  return { u: (c - frame.left) / (frame.right - frame.left), v: (r - frame.top) / (frame.bottom - frame.top) };
}
