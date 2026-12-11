import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { checkScan, cropBox, scanId } from "./signatures.js";

/** The blank official form at 150 dpi; signatures are drawn on it at the boxes' places. */
const BLANK = readFileSync(resolve(process.cwd(), "apps/desktop/test/fixtures/blank-form-150dpi.png"));
const PX = 150 / 72;

const scribble = (x: number, y: number, w: number) =>
  `<path d="M ${x} ${y} c ${w * 0.1} -18 ${w * 0.2} 18 ${w * 0.3} 0 s ${w * 0.2} -22 ${w * 0.3} 4 s ${w * 0.15} 14 ${w * 0.3} -8" stroke="#1a1a40" stroke-width="3" fill="none"/>`;

/** A scan of the form with signatures in the given boxes (points from the top-left of the page). */
async function scan({ oldName = false, newName = false, guardian = false, degrees = 0, faint = false } = {}) {
  const marks = [
    oldName && scribble(300 * PX, 362 * PX, 150 * PX),
    newName && scribble(280 * PX, 590 * PX, 200 * PX),
    guardian && scribble(75 * PX, 364 * PX, 100 * PX),
  ].filter(Boolean);
  const meta = await sharp(BLANK).metadata();
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}" height="${meta.height}">${marks.join("")}</svg>`);
  let image = sharp(BLANK).flatten({ background: "#fff" }).composite([{ input: svg }]);
  if (degrees) image = sharp(await image.png().toBuffer()).rotate(degrees, { background: "#f4f4f4" });
  if (faint) image = sharp(await image.png().toBuffer()).linear(0.15, 255 * 0.85);
  return new Uint8Array(await image.jpeg({ quality: 85 }).toBuffer());
}

const results = async (bytes: Uint8Array, name = "application-form.jpg", boxes = ["old_name", "new_name"] as Array<"old_name" | "new_name" | "guardian">) =>
  Object.fromEntries(Object.entries((await checkScan(name, bytes, boxes)).boxes).map(([k, v]) => [k, v!.result]));

// Spec 0004 AC 8, on the real form
describe("signature check on the official form", () => {
  it("says empty for the blank form", async () => {
    expect(await results(await scan())).toEqual({ old_name: "empty", new_name: "empty" });
  });

  it("finds signatures where they are", async () => {
    expect(await results(await scan({ newName: true }))).toEqual({ old_name: "empty", new_name: "signed" });
    expect(await results(await scan({ oldName: true, newName: true }))).toEqual({ old_name: "signed", new_name: "signed" });
  });

  it("checks the guardian's box for a minor", async () => {
    expect(await results(await scan({ oldName: true, newName: true, guardian: true }), undefined, ["old_name", "new_name", "guardian"])).toEqual({
      old_name: "signed",
      new_name: "signed",
      guardian: "signed",
    });
  });

  it("copes with a scan turned 2°", async () => {
    expect(await results(await scan({ oldName: true, newName: true, degrees: 2 }))).toEqual({ old_name: "signed", new_name: "signed" });
    expect(await results(await scan({ newName: true, degrees: -2 }))).toEqual({ old_name: "empty", new_name: "signed" });
  });

  it("says unclear for a faint scan", async () => {
    const check = await checkScan("application-form.jpg", await scan({ oldName: true, newName: true, faint: true }), ["old_name", "new_name"]);
    expect(check.problem).toBe("faint");
  });

  it("reads a scanned PDF (a JPEG page inside)", async () => {
    const pdf = await PDFDocument.create();
    const jpg = await pdf.embedJpg(await scan({ oldName: true, newName: true }));
    pdf.addPage([595, 842]).drawImage(jpg, { x: 0, y: 0, width: 595, height: 842 });
    expect(await results(await pdf.save(), "application-form.pdf")).toEqual({ old_name: "signed", new_name: "signed" });
  });

  it("says unclear, not signed, for a file it can't read", async () => {
    const check = await checkScan("application-form.pdf", new TextEncoder().encode("nope"), ["new_name"]);
    expect(check.boxes.new_name?.result).toBe("unclear");
  });

  it("identifies scans by content, and crops a box for the operator", async () => {
    const bytes = await scan({ newName: true });
    expect(scanId(bytes)).toMatch(/^[0-9a-f]{32}$/);
    const crop = await cropBox("application-form.jpg", bytes, "new_name");
    const meta = await sharp(crop!).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width!).toBeGreaterThan(meta.height!);
  });
});
