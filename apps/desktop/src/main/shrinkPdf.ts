import { inflateSync } from "node:zlib";
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, type PDFObject } from "pdf-lib";
import sharp from "sharp";

/**
 * Makes a scanned PDF smaller (spec 0020) by saving the pictures inside it again. Text, page order, page size
 * and rotation stay as they are. Best quality first; stops at the first that fits.
 */
export type Shrunk = { ok: true; bytes: Uint8Array; pages: number } | { ok: false; reason: "no_pictures" | "too_big" };

/** Dots per inch and JPEG quality, best first. The last is the least that stays readable. */
const STEPS = [
  [300, 80],
  [300, 65],
  [200, 80],
  [200, 65],
  [150, 75],
  [150, 60],
  [150, 50],
  [120, 50],
] as const;

const A4_INCHES = 11.69;
const A3_INCHES = 16.6;
/** Pictures saved at the same time; keeps memory in check on long documents. */
const AT_ONCE = 4;

interface Picture {
  ref: PDFRef;
  stream: PDFRawStream;
  open: () => sharp.Sharp;
  channels: 1 | 3;
}

const name = (s: string) => PDFName.of(s);

function filtersOf(stream: PDFRawStream): string[] {
  const filter = stream.dict.lookup(name("Filter"));
  if (filter instanceof PDFName) return [filter.asString()];
  if (filter instanceof PDFArray) return filter.asArray().map((f) => (f instanceof PDFName ? f.asString() : "?"));
  return filter ? ["?"] : [];
}

/** Colours per pixel, or undefined for palettes, CMYK and anything else that isn't plain grey or RGB. */
function channelsOf(space: PDFObject | undefined): 1 | 3 | undefined {
  if (space === name("DeviceRGB")) return 3;
  if (space === name("DeviceGray")) return 1;
  if (!(space instanceof PDFArray) || space.size() < 2) return undefined;
  const kind = space.lookup(0);
  if (kind === name("CalRGB")) return 3;
  if (kind === name("CalGray")) return 1;
  if (kind !== name("ICCBased")) return undefined;
  const profile = space.lookup(1);
  const n = profile instanceof PDFRawStream ? profile.dict.lookup(name("N")) : undefined;
  const count = n instanceof PDFNumber ? n.asNumber() : 0;
  return count === 1 || count === 3 ? count : undefined;
}

async function asPicture(ref: PDFRef, stream: PDFRawStream): Promise<Picture | undefined> {
  const { dict } = stream;
  const number = (key: string) => {
    const v = dict.lookup(name(key));
    return v instanceof PDFNumber ? v.asNumber() : 0;
  };
  const channels = channelsOf(dict.lookup(name("ColorSpace")));
  // A Mask given as an array hides exact colours, which saving again would change.
  if (!channels || number("BitsPerComponent") !== 8 || dict.lookup(name("Mask")) instanceof PDFArray) return undefined;
  const filters = filtersOf(stream);
  try {
    if (filters.at(-1) === "/DCTDecode") {
      const before = filters.slice(0, -1);
      if (dict.has(name("DecodeParms")) || before.some((f) => f !== "/FlateDecode")) return undefined;
      const jpeg = before.reduce<Uint8Array>((bytes) => inflateSync(bytes), stream.contents);
      const meta = await sharp(jpeg).metadata();
      if (meta.format !== "jpeg" || meta.channels !== channels) return undefined;
      // The PDF says what the colours mean, not a profile inside the JPEG.
      return { ref, stream, channels, open: () => sharp(jpeg, { ignoreIcc: true }) };
    }
    const [width, height] = [number("Width"), number("Height")];
    if (filters.some((f) => f !== "/FlateDecode") || !width || !height) return undefined;
    const pixels = decodePDFRawStream(stream).decode();
    if (pixels.length !== width * height * channels) return undefined;
    return { ref, stream, channels, open: () => sharp(pixels, { raw: { width, height, channels } }) };
  } catch {
    return undefined; // a picture the app can't read stays as it is
  }
}

async function findPictures(pdf: PDFDocument): Promise<Picture[]> {
  const images: Array<[PDFRef, PDFRawStream]> = [];
  const masks = new Set<PDFObject>();
  for (const [ref, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.lookup(name("Subtype")) !== name("Image")) continue;
    images.push([ref, obj]);
    for (const key of ["SMask", "Mask"]) {
      const mask = obj.dict.get(name(key));
      if (mask) masks.add(mask);
    }
  }
  const pictures: Picture[] = [];
  for (const [ref, stream] of images) {
    const picture = masks.has(ref) ? undefined : await asPicture(ref, stream);
    if (picture) pictures.push(picture);
  }
  return pictures;
}

/** The long side dots per inch are counted on: A4, or the real page when it's larger. */
function longSideInches(pdf: PDFDocument): number {
  const longest = Math.max(0, ...pdf.getPages().map((p) => Math.max(p.getWidth(), p.getHeight()) / 72));
  // Phone apps often give one point per pixel, a page metres long; its size says nothing.
  return longest > A3_INCHES ? A4_INCHES : Math.max(A4_INCHES, longest);
}

interface Saved {
  data: Uint8Array;
  width: number;
  height: number;
}

async function saveAgain(p: Picture, longSide: number, quality: number): Promise<Saved> {
  const { data, info } = await p
    .open()
    .resize({ width: longSide, height: longSide, fit: "inside", withoutEnlargement: true })
    .toColourspace(p.channels === 1 ? "b-w" : "srgb")
    .jpeg({ quality, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
}

function replace(pdf: PDFDocument, p: Picture, saved: Saved) {
  const dict: PDFDict = p.stream.dict.clone(pdf.context);
  dict.set(name("Width"), PDFNumber.of(saved.width));
  dict.set(name("Height"), PDFNumber.of(saved.height));
  dict.set(name("Filter"), name("DCTDecode"));
  dict.delete(name("DecodeParms"));
  pdf.context.assign(p.ref, PDFRawStream.of(dict, saved.data));
}

export async function shrinkPdf(bytes: Uint8Array, budget: number): Promise<Shrunk> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const pictures = await findPictures(pdf);
  if (!pictures.length) return { ok: false, reason: "no_pictures" };
  const inches = longSideInches(pdf);

  for (let step = 0; step < STEPS.length; step++) {
    const [dpi, quality] = STEPS[step]!;
    let total = 0;
    for (let i = 0; i < pictures.length; i += AT_ONCE) {
      const group = pictures.slice(i, i + AT_ONCE);
      const saved = await Promise.all(group.map((p) => saveAgain(p, Math.ceil(dpi * inches), quality)));
      for (const [j, p] of group.entries()) {
        const s = saved[j]!;
        const smaller = s.data.length < p.stream.contents.length;
        if (smaller) replace(pdf, p, s);
        else pdf.context.assign(p.ref, p.stream);
        total += smaller ? s.data.length : p.stream.contents.length;
      }
    }
    if (total <= budget) {
      const out = await pdf.save();
      if (out.length <= budget) return { ok: true, bytes: out, pages: pdf.getPageCount() };
    }
    // One step takes off well under half, so when it's over twice the limit the next can't fit. Never skip the last.
    if (total > budget * 2 && step + 2 < STEPS.length) step++;
  }
  return { ok: false, reason: "too_big" };
}
