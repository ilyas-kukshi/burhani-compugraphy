import { beforeAll, describe, expect, it } from "vitest";
import { degrees, PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { prepareDocument } from "./prepare.js";
import { shrinkPdf } from "./shrinkPdf.js";

// Spec 0020. Made-up scans: noise, so JPEG sizes behave like a real scanner's.
const MB = 1024 * 1024;

function noise(width: number, height: number, channels: 1 | 3, amount: number) {
  const raw = Buffer.alloc(width * height * channels);
  let s = 7;
  for (let i = 0; i < raw.length; i++) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    raw[i] = 170 + ((s >> 16) % amount);
  }
  return raw;
}

async function scan(width: number, height: number, { amount = 28, quality = 90, grey = false } = {}) {
  const channels = grey ? 1 : 3;
  const image = sharp(noise(width, height, channels, amount), { raw: { width, height, channels } });
  return new Uint8Array(await (grey ? image.toColourspace("b-w") : image).jpeg({ quality }).toBuffer());
}

async function pdfOf(pages: Uint8Array[], size: [number, number] = [595, 842]) {
  const doc = await PDFDocument.create();
  for (const jpeg of pages) doc.addPage(size).drawImage(await doc.embedJpg(jpeg), { x: 0, y: 0, width: size[0], height: size[1] });
  return doc.save();
}

/** The pictures in page order, read back from the saved file. */
async function pictures(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const out = [];
  for (const page of doc.getPages()) {
    const found = page.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
    for (const [, ref] of found.entries()) {
      const s = doc.context.lookup(ref) as PDFRawStream;
      const declared = [s.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber(), s.dict.lookup(PDFName.of("Height"), PDFNumber).asNumber()];
      out.push({ declared, dict: s.dict, contents: s.contents, meta: await sharp(s.contents).metadata() });
    }
  }
  return out;
}

const shrunk = async (bytes: Uint8Array, budget = MB) => {
  const r = await shrinkPdf(bytes, budget);
  if (!r.ok) throw new Error(r.reason);
  return r.bytes;
};

let page: Uint8Array;
beforeAll(async () => {
  page = await scan(2480, 3508);
}, 60_000);

describe("shrinking a PDF", () => {
  it("fits a one-page scan, same page size, original untouched, with the note", async () => {
    const original = await pdfOf([page]);
    expect(original.length).toBeGreaterThan(MB);
    const copy = Uint8Array.from(original);
    const r = await prepareDocument([{ name: "AP-ADHR.pdf", bytes: original }], "address proof");
    if (!r.ok) throw new Error(r.message);
    expect(r).toMatchObject({ type: "pdf", pages: 1, note: expect.stringMatching(/^\d+ KB \(was \d+\.\d MB\)$|^1\.0 MB \(was \d+\.\d MB\)$/) });
    expect(r.bytes.length).toBeLessThanOrEqual(MB);
    expect((await PDFDocument.load(r.bytes)).getPage(0).getSize()).toEqual({ width: 595, height: 842 });
    const [p] = await pictures(r.bytes);
    expect([p!.meta.width, p!.meta.height]).toEqual(p!.declared);
    expect(original).toEqual(copy);
  }, 120_000);

  it("keeps several pages in order and at 120 dots per inch or more", async () => {
    const pages = await Promise.all([1600, 1800, 2000, 2200].map((w) => scan(w, 3000, { amount: 12 })));
    const doc = await PDFDocument.create();
    for (const [i, jpeg] of pages.entries()) doc.addPage([500 + i, 842]).drawImage(await doc.embedJpg(jpeg), { x: 0, y: 0, width: 500, height: 842 });
    const original = await doc.save();
    const out = await shrunk(original, Math.floor(original.length / 4));
    expect((await PDFDocument.load(out)).getPages().map((p) => p.getWidth())).toEqual([500, 501, 502, 503]);
    const widths = (await pictures(out)).map((p) => p.declared[0]!);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    for (const p of await pictures(out)) expect(Math.max(...p.declared)).toBeGreaterThanOrEqual(Math.floor(120 * 11.69));
  }, 120_000);

  it("keeps 120 dots per inch on legal-size paper too", async () => {
    const original = await pdfOf([await scan(2550, 4200)], [612, 1008]);
    // Find the smallest it will go: tighten the limit until it refuses.
    let last: Uint8Array | undefined;
    for (let budget = MB; ; budget = Math.floor(budget * 0.8)) {
      const r = await shrinkPdf(original, budget);
      if (!r.ok) break;
      last = r.bytes;
    }
    expect(Math.max(...(await pictures(last!))[0]!.declared)).toBeGreaterThanOrEqual(1680);
  }, 120_000);

  it("refuses rather than go below the readable limit", async () => {
    expect(await shrinkPdf(await pdfOf([page]), 3_000)).toEqual({ ok: false, reason: "too_big" });
    const many = await pdfOf(await Promise.all(Array.from({ length: 9 }, () => scan(1000, 1400, { amount: 86, quality: 95 }))));
    expect(await prepareDocument([{ name: "affidavit.pdf", bytes: many }], "affidavit")).toEqual({
      ok: false,
      message: expect.stringMatching(/^affidavit\.pdf is \d+\.\d MB and can't be brought under 1 MB without becoming unreadable\. Scan it again at a lower quality\.$/),
    });
  }, 120_000);

  it("keeps rotation and grey pictures, and a picture shared by two pages", async () => {
    const doc = await PDFDocument.create();
    const image = await doc.embedJpg(await scan(2480, 3508, { grey: true, amount: 40 }));
    for (const turn of [90, 0]) {
      const p = doc.addPage([595, 842]);
      p.setRotation(degrees(turn));
      p.drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
    }
    const original = await doc.save();
    const out = await shrunk(original, Math.floor(original.length / 3));
    expect((await PDFDocument.load(out)).getPages().map((p) => p.getRotation().angle)).toEqual([90, 0]);
    for (const p of await pictures(out)) {
      expect(p.meta.channels).toBe(1);
      expect(p.dict.get(PDFName.of("ColorSpace"))).toBe(PDFName.of("DeviceGray"));
    }
  }, 120_000);

  it("turns a plain 8-bit picture into a JPEG with the same colours", async () => {
    const doc = await PDFDocument.create();
    const [width, height] = [1000, 1400];
    const raw = Buffer.alloc(width * height * 3);
    noise(width, height, 3, 30).copy(raw);
    for (let i = 0; i < raw.length; i += 3) raw[i] = 30; // little red
    const ref = doc.context.register(
      doc.context.flateStream(raw, { Type: "XObject", Subtype: "Image", Width: width, Height: height, BitsPerComponent: 8, ColorSpace: "DeviceRGB" }),
    );
    doc.addPage([595, 842]).node.setXObject(PDFName.of("Im0"), ref);
    const [p] = await pictures(await shrunk(await doc.save()));
    expect(p!.dict.get(PDFName.of("Filter"))).toBe(PDFName.of("DCTDecode"));
    const { channels } = await sharp(p!.contents).stats();
    expect(channels[0]!.mean).toBeLessThan(45);
    expect(channels[1]!.mean).toBeGreaterThan(170);
  }, 60_000);

  it("leaves masks and unusual pictures alone", async () => {
    const doc = await PDFDocument.create();
    const image = await doc.embedJpg(await scan(1200, 1600, { amount: 60 }));
    await image.embed();
    const odd = doc.context.lookup(image.ref) as PDFRawStream;
    odd.dict.set(PDFName.of("ColorSpace"), PDFArray.withContext(doc.context));
    doc.addPage().node.setXObject(PDFName.of("Im0"), image.ref);
    expect(await shrinkPdf(await doc.save(), 50_000)).toEqual({ ok: false, reason: "no_pictures" });
  }, 60_000);

  it("keeps today's message when there's no picture to shrink", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    await doc.attach(noise(1200, 1200, 1, 86), "x.bin");
    doc.context.register(PDFRawStream.of(doc.context.obj({}), new Uint8Array(1.2 * MB)));
    const r = await prepareDocument([{ name: "pan.pdf", bytes: await doc.save() }], "photo proof");
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/^pan\.pdf is \d\.\d MB, over the portal's 1 MB\. Scan it again/) });
  });
});

describe("numbered pages with PDFs", () => {
  it("shrinks a large PDF among them; one PDF, in order", async () => {
    const files = [
      { name: "aff-1.pdf", bytes: await pdfOf([page], [500, 842]) },
      { name: "aff-2.jpg", bytes: await scan(2000, 2000) },
      { name: "aff-3.pdf", bytes: await pdfOf([await scan(600, 800, { amount: 10 })], [510, 842]) },
    ];
    const r = await prepareDocument(files, "affidavit");
    if (!r.ok) throw new Error(r.message);
    expect(r).toMatchObject({ type: "pdf", pages: 3 });
    expect(r.bytes.length).toBeLessThanOrEqual(MB);
    const sizes = (await PDFDocument.load(r.bytes)).getPages().map((p) => Math.round(p.getWidth()));
    expect(sizes).toEqual([500, 595, 510]);
  }, 120_000);
});
