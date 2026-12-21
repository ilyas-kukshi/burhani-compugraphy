import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { MAX_DOCUMENT_BYTES, PHOTO, prepareDocument, preparePhoto } from "./prepare.js";

/** A photo-like image: noise over a gradient, so JPEG sizes are realistic. */
async function photo(width: number, height: number, quality = 90, noise = 60) {
  const raw = Buffer.alloc(width * height * 3);
  let s = 1;
  for (let i = 0; i < raw.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    raw[i] = (((i / 3) % width) / width) * 180 + (s % noise);
  }
  return new Uint8Array(await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality }).toBuffer());
}

// Spec 0004 AC 5
describe("photo", () => {
  it("comes out 160 × 210, JPEG, 5–20 KB", async () => {
    const r = await preparePhoto({ name: "photo.jpg", bytes: await photo(1200, 1600, 90, 12) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const meta = await sharp(r.bytes).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([160, 210, "jpeg"]);
    expect(r.bytes.length).toBeGreaterThanOrEqual(PHOTO.minBytes);
    expect(r.bytes.length).toBeLessThanOrEqual(PHOTO.maxBytes);
    expect(r.note).toMatch(/^160×210, \d+ KB$/);
  });

  it("pads a very plain photo up to the portal's 5 KB minimum, keeping it a valid JPEG", async () => {
    const plain = new Uint8Array(await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#d8d2c8" } }).jpeg().toBuffer());
    const r = await preparePhoto({ name: "photo.jpg", bytes: plain });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bytes.length).toBeGreaterThanOrEqual(PHOTO.minBytes);
    expect(r.bytes.length).toBeLessThanOrEqual(PHOTO.maxBytes);
    const meta = await sharp(r.bytes).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([160, 210, "jpeg"]);
  });

  it("enlarges a photo that's too small, and says so", async () => {
    const r = await preparePhoto({ name: "photo.jpg", bytes: await photo(120, 150) });
    if (!r.ok) throw new Error(r.message);
    const meta = await sharp(r.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([PHOTO.width, PHOTO.height]);
    expect(r.bytes.length).toBeGreaterThanOrEqual(PHOTO.minBytes);
    expect(r.bytes.length).toBeLessThanOrEqual(PHOTO.maxBytes);
    expect(r.note).toMatch(/^160×210, \d+ KB \(enlarged from 120 px wide\)$/);
  });

  it("refuses a PDF photo", async () => {
    expect(await preparePhoto({ name: "photo.pdf", bytes: new Uint8Array(10) })).toEqual({ ok: false, message: "The photo must be a JPG." });
  });
});

// Spec 0004 AC 6
describe("documents", () => {
  it("keeps a JPG under 1 MB as it is", async () => {
    const bytes = await photo(800, 1000, 70);
    const r = await prepareDocument([{ name: "address-proof-aadhaar.jpg", bytes }], "address proof");
    expect(r).toMatchObject({ ok: true, type: "jpg" });
    if (r.ok) expect(r.bytes).toBe(bytes);
  });

  it("re-compresses a JPG over 1 MB to fit", async () => {
    const bytes = await photo(2500, 3000, 100);
    expect(bytes.length).toBeGreaterThan(MAX_DOCUMENT_BYTES);
    const r = await prepareDocument([{ name: "address-proof-aadhaar.jpg", bytes }], "address proof");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.bytes.length).toBeLessThanOrEqual(MAX_DOCUMENT_BYTES);
      expect(r.note).toMatch(/\(was \d+\.\d MB\)$/);
    }
  }, 60_000);

  it("combines numbered pages into one PDF under 1 MB, in order", async () => {
    const pages = await Promise.all([1, 2, 3].map(async (n) => ({ name: `legal-affidavit-${n}.jpg`, bytes: await photo(1000 * n, 4000, 95) })));
    const r = await prepareDocument(pages, "affidavit");
    expect(r).toMatchObject({ ok: true, type: "pdf", pages: 3 });
    if (!r.ok) return;
    expect(r.bytes.length).toBeLessThanOrEqual(MAX_DOCUMENT_BYTES);
    const pdf = await PDFDocument.load(r.bytes);
    const widths = pdf.getPages().map((p) => p.getWidth());
    expect(widths[0]).toBeLessThan(widths[2]!); // page order kept (page widths grow with n here)
  }, 60_000);

  it("keeps a PDF under 1 MB, and flags one over 1 MB", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const small = await doc.save();
    expect(await prepareDocument([{ name: "photo-proof-pan.pdf", bytes: small }], "photo proof")).toMatchObject({ ok: true, type: "pdf", pages: 1 });
    const big = await PDFDocument.create();
    const image = await big.embedJpg(await photo(2500, 3000, 100));
    big.addPage().drawImage(image, { x: 0, y: 0, width: 500, height: 700 });
    const r = await prepareDocument([{ name: "photo-proof-pan.pdf", bytes: await big.save() }], "photo proof");
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/^photo-proof-pan\.pdf is \d\.\d MB, over the portal's 1 MB\./) });
  }, 60_000);

  // Spec 0004 AC 7
  it("flags files that can't be opened, with the reason", async () => {
    expect(await prepareDocument([{ name: "legal-affidavit.pdf", bytes: new TextEncoder().encode("not a pdf") }], "affidavit")).toEqual({
      ok: false,
      message: "legal-affidavit.pdf can't be opened. It may be damaged; scan it again.",
    });
    const png = new Uint8Array(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).png().toBuffer());
    expect(await prepareDocument([{ name: "legal-affidavit.jpg", bytes: png }], "affidavit")).toEqual({
      ok: false,
      message: "legal-affidavit.jpg isn't really a JPG. Save it as JPG or PDF.",
    });
  });

  it("never changes the original bytes", async () => {
    const bytes = await photo(2500, 3000, 100);
    const copy = Uint8Array.from(bytes);
    await prepareDocument([{ name: "x.jpg", bytes }], "x");
    expect(bytes).toEqual(copy);
  }, 60_000);
});
