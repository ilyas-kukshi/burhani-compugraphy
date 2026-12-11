/**
 * Where each value goes on the official template (NameChangeAppFormEng.pdf, 587.52 × 840.96 pt).
 *
 * Measured from the scanned page rendered at exactly 2 px per point: pixel positions of the box
 * lines and label baselines, halved, then flipped to PDF coordinates (origin bottom-left).
 * The scan is very slightly skewed; boxes carry a small inner padding to absorb it.
 * To adjust a position, change it here and re-run the visual check (plan 0002, step 6).
 */

export const PAGE = { width: 587.52, height: 840.96 } as const;

/** Converts a distance from the top of the page (pt) to a PDF y coordinate. */
const fromTop = (pt: number) => PAGE.height - pt;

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

const PAD = 3; // inner padding inside name boxes

/** Name boxes: columns at 154 / 263.5 / 373.5 / 483 pt; rows 293–305 pt (old) and 317–329 pt (new) from the top. */
const nameBox = (left: number, right: number, baselineFromTop: number): LineSlot => ({
  x: left + PAD,
  y: fromTop(baselineFromTop),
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
 * Reason: the first line continues after "Reason for change of Name ......" (dots end at ~260 pt);
 * further lines run the full width below it. It must stop well above the new-name signature line
 * (~601 pt from the top) to leave room to sign.
 */
export const REASON_AREA = {
  firstLine: { x: 264, width: 522 - 264 },
  otherLines: { x: 87.5, width: 522 - 87.5 },
  /** Baseline of the first line, from the top (same baseline as the label). */
  firstBaselineFromTop: 500.5,
  /** No baseline lower than this, from the top. */
  lastBaselineFromTop: 570,
  font: "regular" as Font,
  maxSize: 8.5,
  minSize: 6.5,
  /** Line spacing as a multiple of the size. */
  leading: 1.25,
  toPdfY: fromTop,
} as const;

/** Corresponding address: values after the colons (~152 pt), stopping ~14 pt short of the page border (~526 pt). */
const addressLine = (baselineFromTop: number, font: Font = "regular"): LineSlot => ({
  x: 152.5,
  y: fromTop(baselineFromTop),
  width: 512 - 152.5,
  font,
  maxSize: 9,
  minSize: 7,
  minScale: 0.7,
});

export const ADDRESS_SLOTS = {
  newName: addressLine(657, "bold"),
  address: addressLine(667),
  pincode: addressLine(676.5),
  // Tel. No (686.5 pt) is left blank.
  mobile: addressLine(696),
} as const;
