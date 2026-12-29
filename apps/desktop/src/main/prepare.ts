import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { shrinkPdf } from "./shrinkPdf.js";

/**
 * Prepares files to the portal's limits (spec 0004). Works on copies; originals are never changed.
 *   photo: 160 × 210 JPEG, 5–20 KB, cropped from the centre (a smaller photo is enlarged)
 *   documents: JPG or PDF ≤ 1 MB, larger ones shrunk (PDFs: spec 0020); numbered pages become one PDF
 */
export const PHOTO = { width: 160, height: 210, minBytes: 5 * 1024, maxBytes: 20 * 1024 };
export const MAX_DOCUMENT_BYTES = 1024 * 1024;

export interface InputFile {
  name: string;
  bytes: Uint8Array;
}

export type Prepared =
  | { ok: true; bytes: Uint8Array; type: "jpg" | "pdf"; pages: number; note?: string }
  | { ok: false; message: string };

const isPdf = (f: InputFile) => /\.pdf$/i.test(f.name);
const kb = (n: number) => `${Math.round(n / 1024)} KB`;
const size = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : kb(n));

async function readable(f: InputFile): Promise<string | undefined> {
  if (isPdf(f)) {
    try {
      await PDFDocument.load(f.bytes);
      return undefined;
    } catch (e) {
      return /encrypt/i.test(String(e)) ? `${f.name} is password-protected. Save it without a password.` : `${f.name} can't be opened. It may be damaged; scan it again.`;
    }
  }
  try {
    const { format } = await sharp(f.bytes).metadata();
    return format === "jpeg" ? undefined : `${f.name} isn't really a JPG. Save it as JPG or PDF.`;
  } catch {
    return `${f.name} can't be opened. It may be damaged; scan it again.`;
  }
}

export async function preparePhoto(f: InputFile): Promise<Prepared> {
  if (isPdf(f)) return { ok: false, message: "The photo must be a JPG." };
  const problem = await readable(f);
  if (problem) return { ok: false, message: problem };
  // Follow the camera's orientation first, so width means the upright width.
  const { data: upright, info } = await sharp(f.bytes).rotate().toBuffer({ resolveWithObject: true });
  // A photo narrower than the portal's size is enlarged rather than refused; the note says so, to look at it.
  const enlarged = info.width < PHOTO.width ? ` (enlarged from ${info.width} px wide)` : "";
  const pixels = await sharp(upright).resize(PHOTO.width, PHOTO.height, { fit: "cover", position: "centre" }).toBuffer();
  for (let quality = 92; quality >= 20; quality -= 6) {
    const bytes = await sharp(pixels).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (bytes.length <= PHOTO.maxBytes) {
      if (bytes.length < PHOTO.minBytes) {
        // Plain photos can come out under the portal's 5 KB minimum: use the best quality, and if
        // that's still too small, pad the file with a JPEG comment (the picture is unchanged).
        const best = await sharp(pixels).jpeg({ quality: 100, chromaSubsampling: "4:4:4" }).toBuffer();
        const padded = best.length >= PHOTO.minBytes ? best : padJpeg(best, PHOTO.minBytes + 512);
        return { ok: true, bytes: padded, type: "jpg", pages: 1, note: `${PHOTO.width}×${PHOTO.height}, ${kb(padded.length)}${enlarged}` };
      }
      return { ok: true, bytes, type: "jpg", pages: 1, note: `${PHOTO.width}×${PHOTO.height}, ${kb(bytes.length)}${enlarged}` };
    }
  }
  return { ok: false, message: "The photo can't be brought under 20 KB. Use a plainer photo." };
}

/** Inserts a comment segment after the JPEG start marker so the file is at least `target` bytes. */
export function padJpeg(jpeg: Uint8Array, target: number): Uint8Array {
  const extra = Math.max(0, target - jpeg.length);
  if (extra === 0) return jpeg;
  const length = Math.min(65533, extra + 2); // segment length includes its own two bytes
  const segment = new Uint8Array(2 + length);
  segment.set([0xff, 0xfe, length >> 8, length & 0xff]);
  segment.fill(0x20, 4); // spaces
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2));
  out.set(segment, 2);
  out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}

/** A JPG at most `budget` bytes: lower quality first, then smaller. */
async function fitJpeg(bytes: Uint8Array, budget: number): Promise<Uint8Array | undefined> {
  if (bytes.length <= budget) return bytes;
  const meta = await sharp(bytes).metadata();
  let width = meta.width ?? 2000;
  for (let round = 0; round < 8; round++) {
    for (const quality of [80, 65, 50, 40]) {
      const out = await sharp(bytes).rotate().resize({ width: Math.round(width), withoutEnlargement: true }).jpeg({ quality, mozjpeg: true }).toBuffer();
      if (out.length <= budget) return out;
    }
    width *= 0.8;
    if (width < 600) break; // smaller than this, a page of text is hard to read
  }
  return undefined;
}

export async function prepareDocument(files: InputFile[], label: string): Promise<Prepared> {
  for (const f of files) {
    const problem = await readable(f);
    if (problem) return { ok: false, message: problem };
  }
  if (files.length === 1) {
    const [f] = files as [InputFile];
    if (isPdf(f)) {
      if (f.bytes.length <= MAX_DOCUMENT_BYTES) return { ok: true, bytes: f.bytes, type: "pdf", pages: (await PDFDocument.load(f.bytes)).getPageCount() };
      const shrunk = await shrinkPdf(f.bytes, MAX_DOCUMENT_BYTES);
      if (shrunk.ok) return { ok: true, bytes: shrunk.bytes, type: "pdf", pages: shrunk.pages, note: `${size(shrunk.bytes.length)} (was ${size(f.bytes.length)})` };
      return {
        ok: false,
        message:
          shrunk.reason === "too_big"
            ? `${f.name} is ${size(f.bytes.length)} and can't be brought under 1 MB without becoming unreadable. Scan it again at a lower quality.`
            : `${f.name} is ${size(f.bytes.length)}, over the portal's 1 MB. Scan it again at a lower quality, or as JPG.`,
      };
    }
    const fitted = await fitJpeg(f.bytes, MAX_DOCUMENT_BYTES);
    if (!fitted) return { ok: false, message: `${f.name} can't be brought under 1 MB without becoming unreadable. Scan it again at a lower quality.` };
    return { ok: true, bytes: fitted, type: "jpg", pages: 1, ...(fitted !== f.bytes ? { note: `${size(fitted.length)} (was ${size(f.bytes.length)})` } : {}) };
  }

  // Several pages: one PDF in page order. JPGs alone share the 1 MB between them; with a PDF among them, the
  // pages are put together first and the whole is shrunk if it's too large.
  const withPdf = files.some(isPdf);
  const perImage = withPdf ? Infinity : Math.floor((MAX_DOCUMENT_BYTES * 0.97) / files.length);
  if (perImage < 60 * 1024) return { ok: false, message: `The ${label} pages together are over the portal's 1 MB. Scan them again at a lower quality.` };
  const out = await PDFDocument.create();
  for (const f of files) {
    if (isPdf(f)) {
      const src = await PDFDocument.load(f.bytes);
      for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
      continue;
    }
    const jpeg = await fitJpeg(f.bytes, perImage);
    if (!jpeg) return { ok: false, message: `The ${label} pages can't be brought under 1 MB together. Scan them again at a lower quality.` };
    const image = await out.embedJpg(jpeg);
    // A4-ish page in points, image scaled to fit.
    const scale = Math.min(595 / image.width, 842 / image.height);
    const page = out.addPage([image.width * scale, image.height * scale]);
    page.drawImage(image, { x: 0, y: 0, width: image.width * scale, height: image.height * scale });
  }
  let bytes = await out.save();
  if (withPdf && bytes.length > MAX_DOCUMENT_BYTES) {
    const shrunk = await shrinkPdf(bytes, MAX_DOCUMENT_BYTES);
    if (shrunk.ok) bytes = shrunk.bytes;
  }
  if (bytes.length > MAX_DOCUMENT_BYTES) return { ok: false, message: `The ${label} pages come to ${size(bytes.length)} together, over 1 MB. Scan them again at a lower quality.` };
  return { ok: true, bytes, type: "pdf", pages: out.getPageCount(), note: `${files.length} pages, ${size(bytes.length)}` };
}
