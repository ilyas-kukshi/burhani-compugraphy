/**
 * Where each value goes on the official template (NameChangeAppFormEng.pdf, 587.52 × 840.96 pt).
 *
 * Measured from the scanned page rendered at exactly 2 px per point: pixel positions of the box
 * lines and label baselines, halved, then flipped to PDF coordinates (origin bottom-left).
 * The scan is very slightly skewed; boxes carry a small inner padding to absorb it.
 * To adjust a position, change it here and re-run the visual check (plan 0002, step 6).
 */

export const PAGE = { width: 587.52, height: 840.96 } as const;

/**
 * The scan is turned very slightly: its lines rise about 0.4 pt for every 100 pt to the right
 * (measured on the page frame and the name boxes, 11 Dec 2026). Baselines below are measured at
 * REF_X; `baselineAt` moves them along that slope, and text is drawn at TEXT_ANGLE so a long line
 * follows the printed rows instead of drifting off them.
 */
export const SKEW = 0.004;
export const TEXT_ANGLE = Math.atan(SKEW); // radians, counter-clockwise
const REF_X = 154;

/** PDF y of a baseline that is `fromTopAtRef` pt from the top at REF_X, moved along the scan's slope to x. */
export const baselineAt = (x: number, fromTopAtRef: number) => PAGE.height - (fromTopAtRef - SKEW * (x - REF_X));

export type Font = "bold" | "regular";

/** A single-line slot: text starts at x, sits on baseline y, and must end before x + width. */
export interface LineSlot {
  x: number;
  y: number;
  width: number;
  font: Font;
  /** Preferred size; text is narrowed, then shrunk, down to the minimums, to fit. */
  maxSize: number;
  minSize: number;
  /** Narrowest horizontal scaling allowed (1 = normal width). */
  minScale: number;
  /** Where the text sits in the slot: left from x (default), or centred across its width. */
  align?: "left" | "center";
  /** Points from the top (at REF_X) of the box's middle: capitals are centred on it instead of sitting on y. */
  middle?: number;
}

/** Height of a Helvetica capital, as a share of the font size. */
export const CAP_HEIGHT = 0.718;

/**
 * A wrapped area: lines start at `xFor(i)`, are at most `widthFor(i)` wide, and sit on
 * `baselineFor(i, size)`. Text shrinks from maxSize to minSize until it fits in `maxLines(size)`.
 */
export interface WrapArea {
  font: Font;
  maxSize: number;
  minSize: number;
  xFor: (line: number) => number;
  widthFor: (line: number) => number;
  baselineFor: (line: number, size: number) => number;
  maxLines: (size: number) => number;
}

const PAD = 3; // inner padding inside name boxes

/**
 * The name table is redrawn with taller rows (spec 0018, redraw.ts): the old-name row grows upwards and
 * the new-name row downwards by TABLE_GROW. Printed rows were 293.4–305.3 and 316.9–328.7 pt from the top.
 */
export const TABLE_GROW = 8.5;
export const TABLE = {
  /** Column lines: left edge of the labels, then the three name columns. */
  columns: [88.3, 153.44, 262.9, 372.85, 482.44],
  oldRow: { top: 293.4 - TABLE_GROW, bottom: 305.3 },
  newRow: { top: 316.9, bottom: 328.7 + TABLE_GROW },
} as const;

const nameBox = (column: 1 | 2 | 3, row: { top: number; bottom: number }): LineSlot => {
  const x = TABLE.columns[column]! + PAD;
  const middle = (row.top + row.bottom) / 2;
  const maxSize = 14;
  return {
    x,
    y: baselineAt(x, middle + (CAP_HEIGHT * maxSize) / 2),
    width: TABLE.columns[column + 1]! - TABLE.columns[column]! - 2 * PAD,
    font: "bold",
    maxSize,
    minSize: 6.5,
    minScale: 0.7,
    align: "center",
    middle,
  };
};

export const NAME_SLOTS = {
  oldName: { first: nameBox(1, TABLE.oldRow), middle: nameBox(2, TABLE.oldRow), last: nameBox(3, TABLE.oldRow) },
  newName: { first: nameBox(1, TABLE.newRow), middle: nameBox(2, TABLE.newRow), last: nameBox(3, TABLE.newRow) },
} as const;

/**
 * Reason: the first line is written on the dotted line after "Reason for change of Name", starting
 * where the dots start (194 pt) and sitting just above them, so the dots read as its underline.
 * Further lines run the full width below it, stopping well above the new-name signature line
 * (~601 pt from the top) to leave room to sign.
 */
const REASON = { firstX: 194, otherX: 87.5, right: 522, firstBaseline: 499.5, lastBaseline: 570, leading: 1.25 };
export const REASON_AREA: WrapArea = {
  font: "regular",
  maxSize: 10,
  minSize: 6.5,
  xFor: (i) => (i === 0 ? REASON.firstX : REASON.otherX),
  widthFor: (i) => REASON.right - (i === 0 ? REASON.firstX : REASON.otherX),
  baselineFor: (i, size) => baselineAt(i === 0 ? REASON.firstX : REASON.otherX, REASON.firstBaseline + i * size * REASON.leading),
  maxLines: (size) => Math.floor((REASON.lastBaseline - REASON.firstBaseline) / (size * REASON.leading) + 1e-9) + 1,
};

/**
 * Corresponding address. The new name is written after "New Name :", and address, pincode and mobile are
 * one block of up to four lines below it, after the colons (~148 pt), stopping ~12 pt short of the page
 * border (~528 pt). The lines are further apart than the printed labels, which stay as they are (spec 0018).
 */
const ADDRESS = { x: 151, right: 516, newNameBaseline: 657.5, firstBaseline: 671, lineStep: 14, lines: 4 };

export const NEW_NAME_SLOT: LineSlot = {
  x: ADDRESS.x,
  y: baselineAt(ADDRESS.x, ADDRESS.newNameBaseline),
  width: ADDRESS.right - ADDRESS.x,
  font: "bold",
  maxSize: 12,
  minSize: 7,
  minScale: 0.7,
};

export const ADDRESS_BLOCK: WrapArea = {
  font: "regular",
  maxSize: 12,
  minSize: 7,
  xFor: () => ADDRESS.x,
  widthFor: () => ADDRESS.right - ADDRESS.x,
  baselineFor: (i) => baselineAt(ADDRESS.x, ADDRESS.firstBaseline + i * ADDRESS.lineStep),
  maxLines: () => ADDRESS.lines,
};
