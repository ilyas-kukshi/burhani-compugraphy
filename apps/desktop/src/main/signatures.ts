import { createHash } from "node:crypto";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import type { SignatureBox } from "@bc/contracts";
import { boxOnScan, checkSignatures, type Gray, type SignatureCheck, type TemplateReference } from "@bc/core";
import official from "@bc/core/assets/forms/gazette-name-change/template-reference.json" with { type: "json" };
import redrawn from "@bc/core/assets/forms/gazette-name-change/template-reference-redrawn.json" with { type: "json" };

/**
 * The signature check on a real scan file (spec 0004): turn a JPG or a scanned PDF page into greyscale
 * pixels, then run the check from @bc/core against the official form's and the redrawn form's references
 * (spec 0018); the check picks whichever matches the scan.
 */
const REFERENCES = [official, redrawn] as unknown as TemplateReference[];
/** Scans are checked at about this width; plenty for ink in a signature box, and fast. */
const WORK_WIDTH = 1700;

/** Identifies a scan by its content, so the operator's decisions stick to that scan only. */
export const scanId = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex").slice(0, 32);

async function toGray(image: Uint8Array | Buffer, raw?: { width: number; height: number; channels: 1 | 3 }): Promise<Gray> {
  const pipeline = raw ? sharp(image, { raw }) : sharp(image).rotate();
  const { data, info } = await pipeline.greyscale().resize({ width: WORK_WIDTH, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

/** The scanned picture on the first page of a PDF, if it's a plain JPEG or 8-bit image. */
async function pdfPageImage(bytes: Uint8Array): Promise<Gray | undefined> {
  const pdf = await PDFDocument.load(bytes);
  const xobjects = pdf.getPage(0).node.Resources()?.lookup(PDFName.of("XObject"));
  if (!(xobjects instanceof PDFDict)) return undefined;
  let best: PDFRawStream | undefined;
  let bestArea = 0;
  for (const [, ref] of xobjects.entries()) {
    const obj = pdf.context.lookup(ref);
    if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
    const w = (obj.dict.get(PDFName.of("Width")) as PDFNumber | undefined)?.asNumber() ?? 0;
    const h = (obj.dict.get(PDFName.of("Height")) as PDFNumber | undefined)?.asNumber() ?? 0;
    if (w * h > bestArea) {
      best = obj;
      bestArea = w * h;
    }
  }
  if (!best) return undefined;
  const filter = best.dict.get(PDFName.of("Filter"));
  const filterName = filter instanceof PDFName ? filter.asString() : String(filter ?? "");
  if (filterName === "/DCTDecode") return toGray(best.contents);
  if (filterName === "/FlateDecode" || filterName === "") {
    const width = (best.dict.get(PDFName.of("Width")) as PDFNumber).asNumber();
    const height = (best.dict.get(PDFName.of("Height")) as PDFNumber).asNumber();
    const bits = (best.dict.get(PDFName.of("BitsPerComponent")) as PDFNumber | undefined)?.asNumber();
    const space = String(best.dict.get(PDFName.of("ColorSpace")) ?? "");
    const channels = space === "/DeviceRGB" ? 3 : space === "/DeviceGray" ? 1 : 0;
    if (bits !== 8 || !channels) return undefined;
    const pixels = decodePDFRawStream(best).decode();
    if (pixels.length !== width * height * channels) return undefined;
    return toGray(Buffer.from(pixels), { width, height, channels: channels as 1 | 3 });
  }
  return undefined; // e.g. fax-style black-and-white images: read by a person instead
}

/** Greyscale pixels of a scan file, or undefined if the app can't read the picture inside it. */
export async function scanToGray(name: string, bytes: Uint8Array): Promise<Gray | undefined> {
  try {
    return /\.pdf$/i.test(name) ? await pdfPageImage(bytes) : await toGray(bytes);
  } catch {
    return undefined;
  }
}

export async function checkScan(name: string, bytes: Uint8Array, boxes: SignatureBox[]): Promise<SignatureCheck & { scan: string }> {
  const gray = await scanToGray(name, bytes);
  const scan = scanId(bytes);
  if (!gray) return { scan, problem: "no_form", boxes: Object.fromEntries(boxes.map((b) => [b, { result: "unclear", ink: 0 }])) };
  return { scan, ...checkSignatures(gray, REFERENCES, boxes) };
}

/** A box cropped from the scan as a PNG, for the operator to look at. */
export async function cropBox(name: string, bytes: Uint8Array, box: SignatureBox): Promise<Uint8Array | undefined> {
  const gray = await scanToGray(name, bytes);
  if (!gray) return undefined;
  const area = boxOnScan(gray, REFERENCES, box);
  if (!area || area.width < 4 || area.height < 4) return undefined;
  const pad = Math.round(area.height * 0.2);
  const left = Math.max(0, area.x - pad);
  const top = Math.max(0, area.y - pad);
  return new Uint8Array(
    await sharp(Buffer.from(gray.data), { raw: { width: gray.width, height: gray.height, channels: 1 } })
      .extract({ left, top, width: Math.min(gray.width - left, area.width + 2 * pad), height: Math.min(gray.height - top, area.height + 2 * pad) })
      .png()
      .toBuffer(),
  );
}
