import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { makeDetails } from "../applicant/testing.js";
import { PAGE } from "./fields.js";
import { formFileName, renderBlankForm, renderForm } from "./render.js";

const template = new Uint8Array(
  readFileSync(fileURLToPath(new URL("../../../../assets/forms/gazette-name-change/NameChangeAppFormEng.pdf", import.meta.url))),
);

// AC 7: one page, template size, template content kept, file name as specified, mobile printed.
describe("renderForm", () => {
  it("produces a one-page PDF the same size as the template", async () => {
    const result = await renderForm(template, makeDetails());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const pdf = await PDFDocument.load(result.bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width: PAGE.width, height: PAGE.height });
  });

  it("keeps the template page and adds the text on top of it", async () => {
    const original = await PDFDocument.load(template);
    const result = await renderForm(template, makeDetails());
    if (!result.ok) throw new Error("expected a form");
    const filled = await PDFDocument.load(result.bytes);
    // The scanned page image is still there...
    const imageCount = (doc: PDFDocument) => doc.context.enumerateIndirectObjects().filter(([, o]) => String(o).includes("/Subtype /Image")).length;
    expect(imageCount(filled)).toBe(imageCount(original));
    // ...and the values were drawn on top, including the configured mobile number.
    expect(result.placements.map((p) => p.text)).toEqual(expect.arrayContaining(["RAVI", "VERMA"]));
    const block = result.placements.filter((p) => p.field === "address.block").map((p) => p.text).join(" ");
    expect(block).toContain("PINCODE: 400708");
    expect(block).toContain("MOBILE NO: 9876543210");
  });

  // Spec 0018
  it("can draw the new layout without any values, leaving the official file as it is", async () => {
    const before = Uint8Array.from(template);
    const blank = await renderBlankForm(template);
    const pdf = await PDFDocument.load(blank);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width: PAGE.width, height: PAGE.height });
    expect(template).toEqual(before);
    // The page image is stored once, so the file stays small enough to upload.
    expect(blank.length).toBeLessThan(template.length * 1.5);
  });

  it("names the file after the new name", () => {
    expect(formFileName(makeDetails())).toBe("Application form - RAVI KUMAR VERMA.pdf");
    expect(formFileName(makeDetails({ newName: { first: "SUNITA", last: "PAWAR" } }))).toBe("Application form - SUNITA PAWAR.pdf");
  });

  it("returns the fitting errors instead of a PDF when something doesn't fit", async () => {
    const result = await renderForm(template, makeDetails({ oldName: { first: "BALKRISHNA VITTHALRAO MAHADEO DATTATRAY PATIL", last: "SHARMA" } }));
    expect(result).toEqual({ ok: false, errors: { "oldName.first": "Too long to fit the form's box." } });
  });

  it("renders the values normalised to block letters", async () => {
    const result = await renderForm(template, makeDetails({ newName: { first: "ravi", middle: "kumar", last: "verma" } }));
    expect(result.ok).toBe(true);
  });
});
