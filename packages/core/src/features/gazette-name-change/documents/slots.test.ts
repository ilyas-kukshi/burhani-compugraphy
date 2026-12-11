import { describe, expect, it } from "vitest";
import { parseFileName, readFileNames, slotLabel } from "./slots.js";

// Spec 0004 AC 1
describe("file names to slots", () => {
  it("maps each documented name to its slot", () => {
    expect(parseFileName("photo.jpg")).toEqual({ kind: "file", slot: "photo" });
    expect(parseFileName("photo-proof-aadhaar.pdf")).toEqual({ kind: "file", slot: "photo_proof:aadhaar" });
    expect(parseFileName("address-proof-electricity-bill.jpeg")).toEqual({ kind: "file", slot: "address_proof:electricity-bill" });
    expect(parseFileName("legal-marriage-certificate.pdf")).toEqual({ kind: "file", slot: "legal:marriage-certificate" });
    expect(parseFileName("age-proof-lc-bonafide.jpg")).toEqual({ kind: "file", slot: "age_proof:lc-bonafide" });
    expect(parseFileName("application-form.pdf")).toEqual({ kind: "file", slot: "application_form" });
  });

  it("ignores case and treats spaces, hyphens and underscores alike", () => {
    expect(parseFileName("Photo Proof_AADHAAR.JPG")).toEqual({ kind: "file", slot: "photo_proof:aadhaar" });
    expect(parseFileName("Address  proof - Ration card.Pdf")).toEqual({ kind: "file", slot: "address_proof:ration-card" });
  });

  it("reads page numbers", () => {
    expect(parseFileName("legal-affidavit-2.jpg")).toEqual({ kind: "file", slot: "legal:affidavit", page: 2 });
    expect(parseFileName("legal affidavit 10.jpg")).toEqual({ kind: "file", slot: "legal:affidavit", page: 10 });
  });

  it("ignores hidden and system files", () => {
    for (const name of [".DS_Store", "Thumbs.db", "desktop.ini", "~$draft.pdf", "._photo.jpg"]) expect(parseFileName(name)).toEqual({ kind: "ignored" });
  });

  it("flags unknown names and unsupported types, never guessing", () => {
    expect(parseFileName("IMG_2041.jpg")).toEqual({ kind: "unknown", reason: "name" });
    expect(parseFileName("photo-proof-voter-id.jpg")).toEqual({ kind: "unknown", reason: "name" });
    expect(parseFileName("photo.png")).toEqual({ kind: "unknown", reason: "type" });
  });
});

describe("reading a folder's file names", () => {
  it("groups pages in number order and lists each filled slot once", () => {
    const r = readFileNames(["legal-affidavit-2.jpg", "photo.jpg", "legal-affidavit-1.jpg", ".DS_Store"]);
    expect(r.problems).toEqual([]);
    expect(r.slots).toEqual({ photo: ["photo.jpg"], "legal:affidavit": ["legal-affidavit-1.jpg", "legal-affidavit-2.jpg"] });
  });

  it("reports unknown names, with what to do", () => {
    expect(readFileNames(["IMG_2041.jpg"]).problems).toEqual([
      { file: "IMG_2041.jpg", message: "IMG_2041.jpg isn't a name the app knows. Rename it to the slot it's for." },
    ]);
    expect(readFileNames(["photo.png"]).problems[0]!.message).toBe("photo.png isn't a JPG or PDF. Save it as JPG or PDF.");
  });

  it("reports two files for one slot, and leaves the slot unfilled", () => {
    const r = readFileNames(["photo.jpg", "photo.pdf"]);
    expect(r.problems).toEqual([{ slot: "photo", message: "Two files for the photo: photo.jpg, photo.pdf. Keep one." }]);
    expect(r.slots.photo).toBeUndefined();
  });

  it("reports missing and repeated pages", () => {
    expect(readFileNames(["legal-affidavit-1.jpg", "legal-affidavit-3.jpg"]).problems[0]!.message).toBe("Page 2 of the affidavit is missing.");
    expect(readFileNames(["legal-affidavit-2.jpg"]).problems[0]!.message).toBe("Page 1 of the affidavit is missing.");
    expect(readFileNames(["legal-affidavit-1.jpg", "legal-affidavit-1.pdf"]).problems[0]!.message).toBe("Two files for page 1 of the affidavit: legal-affidavit-1.jpg, legal-affidavit-1.pdf. Keep one.");
    expect(readFileNames(["legal-affidavit.jpg", "legal-affidavit-1.jpg"]).problems[0]!.message).toBe(
      "The affidavit has both numbered and unnumbered files: legal-affidavit.jpg, legal-affidavit-1.jpg. Number every page.",
    );
  });

  it("doesn't allow pages for the photo", () => {
    expect(readFileNames(["photo-1.jpg", "photo-2.jpg"]).problems[0]!.message).toBe("The photo must be a single file named photo.jpg.");
  });

  it("has a plain label for every slot", () => {
    expect(slotLabel("photo_proof:driving-licence")).toBe("photo proof (driving licence)");
    expect(slotLabel("application_form")).toBe("application form");
  });
});
