/**
 * Spec 0013: finding an applicant's entry on a gazette page from the text's positions (pdf.js text items),
 * and the box around it. Pure: the desktop app reads the PDF and draws.
 *
 * Layout of "Part Two (Change In Name)" pages: two halves side by side; each half has an old-name column
 * (name, then "(M-…)") and a new-name column (name, then address). Entries in a half are stacked, separated
 * by a blank gap.
 */

/** A piece of text on the page, in page units with the origin at the top left (y grows downward). */
export interface TextBit {
  str: string;
  x: number;
  /** Top of the text. */
  y: number;
  w: number;
  h: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * "(M-26489302)", "M-26489302", with spaces, or in Marathi digits ("M-२६४८९२९८"): compared without brackets
 * and spaces, in Western digits.
 */
const squash = (s: string) =>
  s
    .replace(/[\s()]/g, "")
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .toUpperCase();

/** The bits that spell the registration number, possibly split over several items on one line. */
function findRegistration(bits: TextBit[], registration: string): Box | undefined {
  const want = squash(registration);
  for (const line of lines(bits)) {
    // Join the line's items and look for the number; then take the items that make it up.
    let joined = "";
    const owners: TextBit[] = [];
    for (const b of line) {
      for (const _ of squash(b.str)) owners.push(b);
      joined += squash(b.str);
    }
    const at = joined.indexOf(want);
    if (at < 0) continue;
    const hit = owners.slice(at, at + want.length);
    return boundsOf([...new Set(hit)]);
  }
  return undefined;
}

/** Bits grouped into lines (same baseline within a third of a line), top to bottom, left to right. */
function lines(bits: TextBit[]): TextBit[][] {
  const sorted = bits.filter((b) => b.str.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const out: TextBit[][] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    if (last && Math.abs(last[0]!.y - b.y) <= Math.max(last[0]!.h, b.h) / 3) last.push(b);
    else out.push([b]);
  }
  return out.map((l) => l.sort((a, b) => a.x - b.x));
}

function boundsOf(bits: TextBit[]): Box {
  const x = Math.min(...bits.map((b) => b.x));
  const y = Math.min(...bits.map((b) => b.y));
  const right = Math.max(...bits.map((b) => b.x + b.w));
  const bottom = Math.max(...bits.map((b) => b.y + b.h));
  return { x, y, w: right - x, h: bottom - y };
}

/** Lines (as bounds) of the bits whose left edge falls in [from, to), top to bottom. */
function columnLines(bits: TextBit[], from: number, to: number): Box[] {
  return lines(bits.filter((b) => b.x >= from && b.x < to)).map(boundsOf);
}

/** From a starting line, the block of lines that follow each other with no blank gap (both directions). */
function blockAround(col: Box[], start: number): Box[] {
  const gapOk = (a: Box, b: Box) => b.y - (a.y + a.h) < Math.max(a.h, b.h) * 0.9;
  let top = start;
  while (top > 0 && gapOk(col[top - 1]!, col[top]!)) top--;
  let bottom = start;
  while (bottom < col.length - 1 && gapOk(col[bottom]!, col[bottom + 1]!)) bottom++;
  return col.slice(top, bottom + 1);
}

/**
 * Splits a half into its two columns near the entry: the first empty vertical band to the right of the
 * registration number, in the text around it (headers and fragments elsewhere on the page don't matter).
 */
function columnSplit(bits: TextBit[], left: number, right: number, reg: Box): number {
  const near = bits.filter((b) => b.x >= left && b.x < right && b.str.trim() && b.y > reg.y - 80 && b.y < reg.y + 80);
  const spans = near.map((b) => [b.x, b.x + Math.max(b.w, 1)] as const).sort((a, b) => a[0] - b[0]);
  let reach = -Infinity;
  for (const [from, to] of spans) {
    if (reach > -Infinity && from > reach + 3 && from > reg.x + reg.w - 1) return (reach + from) / 2;
    reach = Math.max(reach, to);
  }
  return (left + right) / 2;
}

/**
 * The entry with this registration number: its old-name block (name lines and the number) and the new-name
 * block beside it (name and address), boxed together with a small margin. Undefined when the number isn't on
 * the page.
 */
export function findEntry(bits: TextBit[], registration: string, page: { width: number; height: number }, margin = 4): Box | undefined {
  const reg = findRegistration(bits, registration);
  if (!reg) return undefined;
  const mid = page.width / 2;
  const [left, right] = reg.x < mid ? [0, mid] : [mid, page.width];
  const split = columnSplit(bits, left, right, reg);
  const oldCol = columnLines(bits, left, split);
  const newCol = columnLines(bits, split, right);
  const regLine = oldCol.findIndex((l) => l.y <= reg.y + reg.h / 2 && l.y + l.h >= reg.y + reg.h / 2);
  if (regLine < 0) return undefined;
  const oldBlock = blockAround(oldCol, regLine);
  const top = oldBlock[0]!.y;
  // The new-name block starts level with the old name's first line.
  const first = newCol.findIndex((l) => l.y + l.h > top - oldBlock[0]!.h / 2);
  const newBlock = first < 0 || newCol[first]!.y > oldBlock.at(-1)!.y + oldBlock.at(-1)!.h ? [] : blockAround(newCol, first).filter((l) => l.y >= top - oldBlock[0]!.h / 2);
  const all = boundsOf([...oldBlock, ...newBlock].map((b) => ({ ...b, str: "x" })));
  return { x: all.x - margin, y: all.y - margin, w: all.w + 2 * margin, h: all.h + 2 * margin };
}
