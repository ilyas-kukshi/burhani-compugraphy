import {
  clip,
  closePath,
  endPath,
  fill,
  grayscale,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingGrayscaleColor,
  type PDFEmbeddedPage,
  type PDFPage,
} from "pdf-lib";
import { baselineAt, TABLE, TABLE_GROW } from "./fields.js";

/**
 * Draws the official blank form with a taller name table (spec 0018). The page is drawn as it is, then
 * the table and the blocks around it are covered and put back: the heading block higher, the note and
 * signature block lower. Positions are points from the top at the scan's reference x, so every edge
 * follows the scan's slight turn.
 */
export function drawBlankForm(page: PDFPage, template: PDFEmbeddedPage) {
  page.drawPage(template);

  const region = (x0: number, x1: number, top: number, bottom: number) => [
    moveTo(x0, baselineAt(x0, top)),
    lineTo(x1, baselineAt(x1, top)),
    lineTo(x1, baselineAt(x1, bottom)),
    lineTo(x0, baselineAt(x0, bottom)),
    closePath(),
  ];
  const cover = (x0: number, x1: number, top: number, bottom: number) =>
    page.pushOperators(pushGraphicsState(), setFillingGrayscaleColor(1), ...region(x0, x1, top, bottom), fill(), popGraphicsState());
  /** Puts back a region of the blank form, `down` points lower (negative: higher). */
  const move = (x0: number, x1: number, top: number, bottom: number, down: number) => {
    page.pushOperators(pushGraphicsState(), ...region(x0, x1, top + down, bottom + down), clip(), endPath());
    page.drawPage(template, { x: 0, y: -down });
    page.pushOperators(popGraphicsState());
  };

  // Cover everything that moves, keeping the labels row between the two name rows.
  cover(58, 512, 82, 304.4);
  cover(58, 512, 317.6, 412);
  move(58, 512, 82, 292.2, -TABLE_GROW); // heading and instructions
  move(58, 512, 330.3, 410, TABLE_GROW); // note, guardian and old-name signature
  move(90, 151.5, 294.6, 304.3, -TABLE_GROW / 2); // "Old Name", centred in its cell
  move(90, 151.5, 318, 327.8, TABLE_GROW / 2); // "New Name"

  const line = (x0: number, top0: number, x1: number, top1: number) =>
    page.drawLine({ start: { x: x0, y: baselineAt(x0, top0) }, end: { x: x1, y: baselineAt(x1, top1) }, thickness: 0.7, color: grayscale(0.1) });
  const left = TABLE.columns[0];
  const right = TABLE.columns[TABLE.columns.length - 1]!;
  for (const row of [TABLE.oldRow, TABLE.newRow]) {
    line(left, row.top, right, row.top);
    line(left, row.bottom, right, row.bottom);
    for (const x of TABLE.columns) line(x, row.top, x, row.bottom);
  }
}
