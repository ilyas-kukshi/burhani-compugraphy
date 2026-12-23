import {
  PDFDocument,
  PDFOperator,
  PDFOperatorNames,
  PDFNumber,
  StandardFonts,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  setFillingGrayscaleColor,
  setFontAndSize,
  setTextMatrix,
  showText,
  type PDFFont,
} from "pdf-lib";
import type { ApplicantDetails } from "@bc/contracts";
import { normalizeDetails } from "../applicant/normalize.js";
import { fullName } from "../dashboard/filter.js";
import { TEXT_ANGLE, type Font } from "./fields.js";
import { drawBlankForm } from "./redraw.js";
import { layoutForm, type FormLayout, type Measure, type Placement } from "./layout.js";

export type RenderResult =
  | { ok: true; bytes: Uint8Array; fileName: string; placements: Placement[] }
  | { ok: false; errors: FormLayout["errors"] };

const FONT_NAMES: Record<Font, StandardFonts> = { bold: StandardFonts.HelveticaBold, regular: StandardFonts.Helvetica };

async function embedFonts(doc: PDFDocument): Promise<Record<Font, PDFFont>> {
  return { bold: await doc.embedFont(FONT_NAMES.bold), regular: await doc.embedFont(FONT_NAMES.regular) };
}

const measureWith =
  (fonts: Record<Font, PDFFont>): Measure =>
  (text, font, size) =>
    fonts[font].widthOfTextAtSize(text, size);

/** Real font metrics, for callers that only need to measure (e.g. live "will it fit" checks). */
export async function createMeasure(): Promise<Measure> {
  return measureWith(await embedFonts(await PDFDocument.create()));
}

/** "Application form - RAVI KUMAR VERMA.pdf" */
export function formFileName(details: ApplicantDetails): string {
  return `Application form - ${fullName(normalizeDetails(details).newName)}.pdf`;
}

/** A new one-page PDF holding the official form in the app's layout, with nothing filled in. */
async function blankDocument(templateBytes: Uint8Array) {
  const source = await PDFDocument.load(templateBytes);
  const doc = await PDFDocument.create();
  const original = source.getPage(0);
  const page = doc.addPage([original.getWidth(), original.getHeight()]);
  drawBlankForm(page, await doc.embedPage(original));
  return { doc, page };
}

/** The blank form in the app's layout (spec 0018), e.g. for the signature check's reference. */
export async function renderBlankForm(templateBytes: Uint8Array): Promise<Uint8Array> {
  return (await blankDocument(templateBytes)).doc.save();
}

/**
 * Writes the details onto the form (spec 0002, layout from spec 0018) and returns the PDF.
 * The official template file isn't changed. Runs in the browser and in Node.
 */
export async function renderForm(templateBytes: Uint8Array, details: ApplicantDetails): Promise<RenderResult> {
  const { doc, page } = await blankDocument(templateBytes);
  const fonts = await embedFonts(doc);
  const layout = layoutForm(details, measureWith(fonts));
  if (Object.keys(layout.errors).length > 0) return { ok: false, errors: layout.errors };

  const fontKeys = { bold: page.node.newFontDictionary(fonts.bold.name, fonts.bold.ref), regular: page.node.newFontDictionary(fonts.regular.name, fonts.regular.ref) };
  // Follow the scan's slight turn so long lines stay on the printed rows (fields.ts, SKEW).
  const cos = Math.cos(TEXT_ANGLE);
  const sin = Math.sin(TEXT_ANGLE);
  for (const p of layout.placements) {
    page.pushOperators(
      pushGraphicsState(),
      setFillingGrayscaleColor(0),
      beginText(),
      setFontAndSize(fontKeys[p.font], p.size),
      PDFOperator.of(PDFOperatorNames.SetTextHorizontalScaling, [PDFNumber.of(Math.round(p.scale * 1000) / 10)]),
      setTextMatrix(cos, sin, -sin, cos, p.x, p.y),
      showText(fonts[p.font].encodeText(p.text)),
      endText(),
      popGraphicsState(),
    );
  }

  return { ok: true, bytes: await doc.save(), fileName: formFileName(details), placements: layout.placements };
}
