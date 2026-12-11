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
const baselineAt = (x: number, fromTopAtRef: number) => PAGE.height - (fromTopAtRef - SKEW * (x - REF_X));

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
}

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

/** Name boxes: columns at 154 / 263.5 / 373.5 / 483 pt; rows 293–305 pt (old) and 317–329 pt (new) from the top. */
const nameBox = (left: number, right: number, baselineFromTop: number): LineSlot => ({
  x: left + PAD,
  y: baselineAt(left + PAD, baselineFromTop),
  width: right - left - 2 * PAD,
  font: "bold",
  maxSize: 9,
  minSize: 6.5,
  minScale: 0.7,
});

const COLUMNS = { first: [154, 263.5], middle: [263.5, 373.5], last: [373.5, 483] } as const;
const OLD_BASELINE = 302.5;
const NEW_BASELINE = 326.5;

export const NAME_SLOTS = {
  oldName: {
    first: nameBox(...COLUMNS.first, OLD_BASELINE),
    middle: nameBox(...COLUMNS.middle, OLD_BASELINE),
    last: nameBox(...COLUMNS.last, OLD_BASELINE),
  },
  newName: {
    first: nameBox(...COLUMNS.first, NEW_BASELINE),
    middle: nameBox(...COLUMNS.middle, NEW_BASELINE),
    last: nameBox(...COLUMNS.last, NEW_BASELINE),
  },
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
  maxSize: 8.5,
  minSize: 6.5,
  xFor: (i) => (i === 0 ? REASON.firstX : REASON.otherX),
  widthFor: (i) => REASON.right - (i === 0 ? REASON.firstX : REASON.otherX),
  baselineFor: (i, size) => baselineAt(i === 0 ? REASON.firstX : REASON.otherX, REASON.firstBaseline + i * size * REASON.leading),
  maxLines: (size) => Math.floor((REASON.lastBaseline - REASON.firstBaseline) / (size * REASON.leading) + 1e-9) + 1,
};

/**
 * Corresponding address. The new name stays on its own line after "New Name :". Address, pincode
 * and mobile are one block that flows across the four rows below (Address, Pincode, Tel. No and
 * Mobile No), after the colons (~148 pt), stopping ~12 pt short of the page border (~528 pt).
 */
const ADDRESS = { x: 151, right: 516, newNameBaseline: 657, firstBaseline: 666.75, rowStep: 9.75, rows: 4 };

export const NEW_NAME_SLOT: LineSlot = {
  x: ADDRESS.x,
  y: baselineAt(ADDRESS.x, ADDRESS.newNameBaseline),
  width: ADDRESS.right - ADDRESS.x,
  font: "bold",
  maxSize: 9,
  minSize: 7,
  minScale: 0.7,
};

export const ADDRESS_BLOCK: WrapArea = {
  font: "regular",
  maxSize: 9,
  minSize: 7,
  xFor: () => ADDRESS.x,
  widthFor: () => ADDRESS.right - ADDRESS.x,
  // Lines follow the printed rows whatever the size, so each row's label still lines up.
  baselineFor: (i) => baselineAt(ADDRESS.x, ADDRESS.firstBaseline + i * ADDRESS.rowStep),
  maxLines: () => ADDRESS.rows,
};
