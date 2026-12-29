import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import type { ApplicantDetails } from "@bc/contracts";
import { LinkStore } from "./links.js";
import { readApplicantFolder } from "./readFolder.js";
import { watchFolder } from "./watch.js";

const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const details: ApplicantDetails = {
  source: "generated_form",
  oldName: { first: "ANITA", middle: "RAMESH", last: "DESAI" },
  newName: { first: "ANITA", middle: "RAMESH", last: "PATIL" },
  reason: "DUE TO MARRIAGE",
  address: "12 SHANTI NAGAR, THANE",
  pincode: "400601",
  formMobile: "",
  minor: false,
  location: {},
};

const jpg = async (width: number, height: number, colour = "#c9b8a6") => new Uint8Array(await sharp({ create: { width, height, channels: 3, background: colour } }).jpeg().toBuffer());

/** A signed application form scan: the real blank form with scribbles in both signature boxes. */
async function signedForm() {
  const blank = readFileSync(resolve(process.cwd(), "apps/desktop/test/fixtures/blank-form-150dpi.png"));
  const px = 150 / 72;
  const path = (x: number, y: number, w: number) => `<path d="M ${x * px} ${y * px} c ${w * 0.3} -40 ${w * 0.6} 40 ${w * px} 0" stroke="#111" stroke-width="3" fill="none"/>`;
  const meta = await sharp(blank).metadata();
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}" height="${meta.height}">${path(290, 365, 160)}${path(270, 592, 200)}</svg>`);
  return new Uint8Array(await sharp(blank).flatten({ background: "#fff" }).composite([{ input: svg }]).jpeg().toBuffer());
}

async function completeFolder() {
  const folder = temp("bc-applicant-");
  writeFileSync(join(folder, "Photo.JPG"), await jpg(600, 800));
  writeFileSync(join(folder, "photo-proof-aadhaar.jpg"), await jpg(1000, 700));
  writeFileSync(join(folder, "address proof electricity bill.jpg"), await jpg(1000, 1400));
  writeFileSync(join(folder, "application-form.jpg"), await signedForm());
  writeFileSync(join(folder, "legal-affidavit-1.jpg"), await jpg(1000, 1400));
  writeFileSync(join(folder, "legal-affidavit-2.jpg"), await jpg(1000, 1400, "#dddddd"));
  writeFileSync(join(folder, ".DS_Store"), "x");
  return folder;
}

// Spec 0004 AC 10
describe("links", () => {
  it("keeps applicant → folder on this computer, surviving a restart", async () => {
    const file = join(temp("bc-links-"), "links.json");
    await new LinkStore(file).set("a1", "/Users/me/Customers/Anita");
    expect(await new LinkStore(file).get("a1")).toBe("/Users/me/Customers/Anita");
    await new LinkStore(file).remove("a1");
    expect(await new LinkStore(file).all()).toEqual({});
  });
});

describe("reading a folder", () => {
  it("reports slot ids and counts only, and prepares copies outside the folder", async () => {
    const folder = await completeFolder();
    const before = readdirSync(folder).sort();
    const preparedRoot = temp("bc-prepared-");
    const { report, view } = await readApplicantFolder({ applicantId: "a1", folder, details, preparedRoot });
    expect(report).toEqual({
      folderFound: true,
      slots: ["address_proof:electricity-bill", "application_form", "legal:affidavit", "photo", "photo_proof:aadhaar"],
      fileProblems: 0,
      pdfSlots: ["legal:affidavit"], // two pages, joined into one PDF (spec 0010 needs to know)
      signatures: { scan: expect.stringMatching(/^[0-9a-f]{32}$/), boxes: { old_name: "signed", new_name: "signed" } },
      contents: expect.stringMatching(/^[0-9a-f]{64}$/), // spec 0025: one fingerprint, no names
    });
    expect(JSON.stringify(report)).not.toContain(folder);
    expect(JSON.stringify(report)).not.toMatch(/\.jpg|\.pdf/i);
    expect(view.slots.find((s) => s.slot === "legal:affidavit")?.prepared).toMatchObject({ type: "pdf", pages: 2 });
    expect(readdirSync(join(preparedRoot, "a1")).sort()).toEqual([
      "address_proof-electricity-bill.jpg",
      "application_form.jpg",
      "legal-affidavit.pdf",
      "photo.jpg",
      "photo_proof-aadhaar.jpg",
    ]);
    expect(readdirSync(folder).sort()).toEqual(before); // nothing written into the folder
  }, 60_000);

  // Spec 0008
  it("reads short names: one Aadhaar fills both proofs, and a minor's bc is also the age proof", async () => {
    const folder = temp("bc-short-");
    writeFileSync(join(folder, "pic.jpg"), await jpg(600, 800));
    writeFileSync(join(folder, "AADHAR.jpg"), await jpg(1000, 700));
    writeFileSync(join(folder, "form.jpg"), await signedForm());
    writeFileSync(join(folder, "aff 1.jpg"), await jpg(1000, 1400));
    writeFileSync(join(folder, "aff 2.jpg"), await jpg(1000, 1400, "#dddddd"));
    writeFileSync(join(folder, "bc.jpg"), await jpg(1000, 1400));
    const preparedRoot = temp("bc-prepared-");
    const { report } = await readApplicantFolder({ applicantId: "a9", folder, details: { ...details, minor: true }, preparedRoot });
    expect(report.fileProblems).toBe(0);
    expect(report.slots).toEqual([
      "address_proof:aadhaar",
      "age_proof:birth-certificate",
      "application_form",
      "legal:affidavit",
      "legal:birth-certificate",
      "photo",
      "photo_proof:aadhaar",
    ]);
    expect(readdirSync(join(preparedRoot, "a9"))).toEqual(expect.arrayContaining(["address_proof-aadhaar.jpg", "photo_proof-aadhaar.jpg"]));
  }, 60_000);

  it("counts unknown names and files that can't be prepared as file problems", async () => {
    const folder = await completeFolder();
    writeFileSync(join(folder, "IMG_2041.jpg"), await jpg(100, 100));
    writeFileSync(join(folder, "photo-proof-pan.pdf"), "not a pdf");
    const { report, view } = await readApplicantFolder({ applicantId: "a2", folder, details, preparedRoot: temp("bc-prepared-") });
    expect(report.fileProblems).toBe(2);
    expect(report.slots).not.toContain("photo_proof:pan");
    expect(view.problems[0]?.message).toContain("IMG_2041.jpg");
    expect(view.slots.find((s) => s.slot === "photo_proof:pan")?.problem).toContain("can't be opened");
  }, 60_000);

  // Spec 0004 AC 12
  it("reports a folder that's gone", async () => {
    const folder = await completeFolder();
    renameSync(folder, `${folder}-moved`);
    dirs.push(`${folder}-moved`);
    const { report, view } = await readApplicantFolder({ applicantId: "a3", folder, details, preparedRoot: temp("bc-prepared-") });
    expect(report).toEqual({ folderFound: false, slots: [], fileProblems: 0 });
    expect(view.found).toBe(false);
  });
});

// Spec 0004 AC 11
describe("watching a folder", () => {
  it("notices added, renamed and removed files within a few seconds, once per burst", async () => {
    const folder = temp("bc-watch-");
    let calls = 0;
    const stop = watchFolder(folder, () => calls++, { settleMs: 200 });
    const waitFor = async (n: number) => {
      for (let i = 0; i < 40 && calls < n; i++) await new Promise((r) => setTimeout(r, 100));
    };
    writeFileSync(join(folder, "photo.jpg"), "a");
    writeFileSync(join(folder, "photo-proof-pan.jpg"), "b");
    await waitFor(1);
    expect(calls).toBe(1);
    renameSync(join(folder, "photo.jpg"), join(folder, "photo-old.jpg"));
    await waitFor(2);
    expect(calls).toBe(2);
    rmSync(join(folder, "photo-old.jpg"));
    await waitFor(3);
    expect(calls).toBe(3);
    stop();
  });
});

// Spec 0025: tells whether the documents changed since the last application, without names or contents.
describe("the documents' fingerprint", () => {
  it("stays the same until a file's contents change, wherever the folder is", async () => {
    const preparedRoot = temp("bc-prepared-");
    const read = async (folder: string) => (await readApplicantFolder({ applicantId: "a1", folder, details, preparedRoot })).report.contents;
    const [one, two] = [temp("bc-one-"), temp("bc-two-")];
    const aadhaar = await jpg(1000, 700);
    for (const f of [one, two]) writeFileSync(join(f, "aadhaar.jpg"), aadhaar);
    const first = await read(one);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(await read(one)).toBe(first);
    expect(await read(two)).toBe(first);
    // The app's receipt isn't a document.
    writeFileSync(join(one, "receipt-2651990000000000900001.pdf"), "x");
    expect(await read(one)).toBe(first);
    writeFileSync(join(one, "aadhaar.jpg"), await jpg(1000, 700, "#ffffff"));
    expect(await read(one)).not.toBe(first);
  }, 30_000);
});
