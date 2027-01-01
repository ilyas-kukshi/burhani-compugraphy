import { describe, expect, it } from "vitest";
import { parseFileName, readFileNames, slotLabel, weddingCardIn } from "./slots.js";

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
    expect(parseFileName("photo-proof-ration-card.jpg")).toEqual({ kind: "unknown", reason: "name" });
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

// Spec 0008: short file names.
const SPELLINGS: Array<[string[], string]> = [
  [["pp-aadhaar", "pp-aadhar", "pp-adhaar", "pp-adhar", "pp-adhr", "pp-aadhr", "pp-adh", "pp-uid", "pp-uidai", "pp-aadhaar-card", "id-adhr", "id-proof-aadhar", "photo-proof-aadhaar"], "photo_proof:aadhaar"],
  [["pan", "pan-card", "pancard", "pp-pan", "id-pan"], "photo_proof:pan"],
  [["dl", "driving", "licence", "license", "driving-licence", "driving-license", "pp-dl", "pp-driving"], "photo_proof:driving-licence"],
  [["election-card", "election", "voter", "voter-id", "voterid", "epic", "ec", "pp-voter"], "photo_proof:election-card"],
  [["passport", "ppt", "pp-ppt", "photo-proof-passport"], "photo_proof:passport"],
  [["ap-aadhaar", "ap-adhr", "addr-aadhar", "add-adhar", "address-adh", "address-proof-aadhaar"], "address_proof:aadhaar"],
  [["eb", "ebill", "bill", "electric", "elec", "electricity", "electricity-bill", "light-bill", "lightbill", "mseb", "msedcl", "ap-eb", "ap-electric", "address-proof-electricity-bill"], "address_proof:electricity-bill"],
  [["rc", "ration", "ration-card", "ap-ration", "ap-rc"], "address_proof:ration-card"],
  [["aff", "affi", "afdvt", "affidavit", "affidavid", "afidavit", "affadavit", "legal-aff", "lgl-aff", "legal-affidavit"], "legal:affidavit"],
  [["mc", "mrg", "marriage", "marriage-certificate", "legal-mc"], "legal:marriage-certificate"],
  [["lc", "slc", "leaving", "school-leaving", "leaving-certificate", "legal-lc", "legal-leaving-certificate"], "legal:leaving-certificate"],
  [["legal-bc", "legal-birth", "legal-birth-certificate"], "legal:birth-certificate"],
  [["age-bc", "agp-birth", "age-proof-birth-certificate", "age-birth-cert"], "age_proof:birth-certificate"],
  [["bonafide", "bona-fide", "lc-bonafide", "age-bonafide", "age-proof-lc-bonafide"], "age_proof:lc-bonafide"],
  [["photo", "pic", "picture"], "photo"],
  [["form", "app-form", "appform", "application", "application-form"], "application_form"],
];

describe("short file names (spec 0008)", () => {
  it("maps every accepted spelling to its slot", () => {
    for (const [names, slot] of SPELLINGS) {
      for (const name of names) expect(parseFileName(`${name}.jpg`), name).toEqual({ kind: "file", slot });
    }
  });

  it("works in any case, with spaces or underscores, and with page numbers", () => {
    expect(parseFileName("PP ADHR.JPG")).toEqual({ kind: "file", slot: "photo_proof:aadhaar" });
    expect(parseFileName("ap_eb.pdf")).toEqual({ kind: "file", slot: "address_proof:electricity-bill" });
    expect(parseFileName("aff-2.jpg")).toEqual({ kind: "file", slot: "legal:affidavit", page: 2 });
    expect(parseFileName("pp adhr 1.jpg")).toEqual({ kind: "file", slot: "photo_proof:aadhaar", page: 1 });
  });

  it("Aadhaar and birth certificate without a group are placed later", () => {
    expect(parseFileName("aadhaar.jpg")).toEqual({ kind: "flexible", document: "aadhaar" });
    expect(parseFileName("adhr-2.jpg")).toEqual({ kind: "flexible", document: "aadhaar", page: 2 });
    expect(parseFileName("bc.pdf")).toEqual({ kind: "flexible", document: "birth" });
    expect(parseFileName("birth-certificate.pdf")).toEqual({ kind: "flexible", document: "birth" });
  });

  it("names only exact spellings, in a group that holds the document", () => {
    for (const name of ["ap-pan", "pp-eb", "elevtric", "pp", "ap", "legal-pan", "age-aff", "pp-photo", "ap-form", "adhaarr"]) {
      expect(parseFileName(`${name}.jpg`), name).toEqual({ kind: "unknown", reason: "name" });
    }
    expect(parseFileName("aff.png")).toEqual({ kind: "unknown", reason: "type" });
  });

  it("Aadhaar alone fills photo proof and address proof", () => {
    const r = readFileNames(["aadhaar.jpg", "photo.jpg"]);
    expect(r.problems).toEqual([]);
    expect(r.slots).toEqual({ photo: ["photo.jpg"], "photo_proof:aadhaar": ["aadhaar.jpg"], "address_proof:aadhaar": ["aadhaar.jpg"] });
  });

  // Spec 0026: it goes in both, whatever else is there.
  it("a plain Aadhaar goes in both proofs, beside other documents", () => {
    expect(readFileNames(["adhr.jpg", "ap-electric.jpg"])).toEqual({
      slots: { "photo_proof:aadhaar": ["adhr.jpg"], "address_proof:aadhaar": ["adhr.jpg"], "address_proof:electricity-bill": ["ap-electric.jpg"] },
      problems: [],
    });
    const r = readFileNames(["aadhaar.jpg", "pp-pan.jpg", "ap-eb.jpg"]);
    expect(r.problems).toEqual([]);
    expect(Object.keys(r.slots).sort()).toEqual(["address_proof:aadhaar", "address_proof:electricity-bill", "photo_proof:aadhaar", "photo_proof:pan"]);
  });

  it("a plain Aadhaar fills only the Aadhaar place no other file takes, and is reported when both are taken", () => {
    expect(readFileNames(["adhr.jpg", "pp-adhr.jpg"])).toEqual({ slots: { "photo_proof:aadhaar": ["pp-adhr.jpg"], "address_proof:aadhaar": ["adhr.jpg"] }, problems: [] });
    expect(readFileNames(["adhr.jpg", "ap-adhr.jpg"]).slots).toEqual({ "photo_proof:aadhaar": ["adhr.jpg"], "address_proof:aadhaar": ["ap-adhr.jpg"] });
    expect(readFileNames(["adhr.jpg", "pp-adhr.jpg", "ap-adhr.jpg"]).problems).toEqual([
      { file: "adhr.jpg", message: "adhr.jpg isn't needed: the Aadhaar is already there as photo proof and address proof. Remove it." },
    ]);
  });

  it("several proofs go together; only two files for one place are blocked, naming the document", () => {
    expect(readFileNames(["pp-passport.jpg", "pp-dl.jpg"])).toEqual({ slots: { "photo_proof:passport": ["pp-passport.jpg"], "photo_proof:driving-licence": ["pp-dl.jpg"] }, problems: [] });
    const r = readFileNames(["pp-dl.jpg", "driving.jpg", "pan.jpg"]);
    expect(r.problems).toEqual([{ slot: "photo_proof:driving-licence", message: "Two files for the photo proof (driving licence): driving.jpg, pp-dl.jpg. Keep one." }]);
    expect(Object.keys(r.slots)).toEqual(["photo_proof:pan"]);
  });

  it("a two-page Aadhaar fills both proofs with both pages", () => {
    const r = readFileNames(["aadhaar-2.jpg", "aadhaar-1.jpg"]);
    expect(r.slots).toEqual({ "photo_proof:aadhaar": ["aadhaar-1.jpg", "aadhaar-2.jpg"], "address_proof:aadhaar": ["aadhaar-1.jpg", "aadhaar-2.jpg"] });
  });

  it("a birth certificate is the legal document, and a minor's age proof too", () => {
    expect(readFileNames(["bc.jpg"]).slots).toEqual({ "legal:birth-certificate": ["bc.jpg"] });
    expect(readFileNames(["bc.jpg"], { minor: true }).slots).toEqual({ "legal:birth-certificate": ["bc.jpg"], "age_proof:birth-certificate": ["bc.jpg"] });
    expect(readFileNames(["bc.jpg", "bonafide.jpg"], { minor: true }).slots).toEqual({ "legal:birth-certificate": ["bc.jpg"], "age_proof:lc-bonafide": ["bonafide.jpg"] });
    expect(readFileNames(["age-bc.jpg"], { minor: true }).slots).toEqual({ "age_proof:birth-certificate": ["age-bc.jpg"] });
  });

  it("two spellings of one document are two files for it", () => {
    expect(readFileNames(["aff.jpg", "affidavit.jpg"]).problems).toEqual([{ slot: "legal:affidavit", message: "Two files for the affidavit: aff.jpg, affidavit.jpg. Keep one." }]);
  });

  it("suggests short names for unknown files", () => {
    expect(readFileNames(["IMG_2041.jpg"]).problems[0]!.message).toBe("IMG_2041.jpg isn't a name the app knows. Rename it to the slot it's for.");
  });
});

describe("wedding card (spec 0015)", () => {
  it("is a document of its own, placed later, in any spelling and with pages", () => {
    for (const name of ["wc", "wedding", "wedding-card", "card", "WEDDING CARD", "Wedding_Card"]) {
      expect(parseFileName(`${name}.jpg`), name).toEqual({ kind: "flexible", document: "wedding" });
    }
    expect(parseFileName("wc-2.jpg")).toEqual({ kind: "flexible", document: "wedding", page: 2 });
    expect(parseFileName("legal-wc.jpg")).toEqual({ kind: "unknown", reason: "name" });
  });

  it("goes in the marriage certificate place when it's free", () => {
    const r = readFileNames(["wc.jpg", "photo.jpg"]);
    expect(r.problems).toEqual([]);
    expect(r.slots).toEqual({ photo: ["photo.jpg"], "legal:marriage-certificate": ["wc.jpg"] });
  });

  it("goes in the affidavit place when there's a marriage certificate", () => {
    expect(readFileNames(["mc.jpg", "wc-1.jpg", "wc-2.jpg"]).slots).toEqual({ "legal:marriage-certificate": ["mc.jpg"], "legal:affidavit": ["wc-1.jpg", "wc-2.jpg"] });
    expect(readFileNames(["aff.jpg", "wc.jpg"]).slots).toEqual({ "legal:affidavit": ["aff.jpg"], "legal:marriage-certificate": ["wc.jpg"] });
  });

  it("is reported when both places are taken", () => {
    const r = readFileNames(["mc.jpg", "aff.jpg", "wc.jpg"]);
    expect(r.problems).toEqual([{ file: "wc.jpg", message: "wc.jpg isn't needed: the marriage certificate and affidavit are already there. Remove it." }]);
    expect(Object.keys(r.slots).sort()).toEqual(["legal:affidavit", "legal:marriage-certificate"]);
  });

  it("two wedding card files without pages are two files for one place", () => {
    expect(readFileNames(["wc.jpg", "wedding.jpg"]).problems).toEqual([{ slot: "legal:marriage-certificate", message: "Two files for the marriage certificate: wc.jpg, wedding.jpg. Keep one." }]);
  });

  it("tells a wedding card's files apart from other documents'", () => {
    expect(weddingCardIn(["wc-1.jpg", "wc-2.jpg"])).toBe(true);
    expect(weddingCardIn(["Wedding Card.pdf"])).toBe(true);
    expect(weddingCardIn(["mc.jpg"])).toBe(false);
    expect(weddingCardIn([])).toBe(false);
  });
});

// Spec 0025: receipts are saved in the applicant's folder; they aren't documents to upload.
describe("the app's own receipts", () => {
  it("are ignored, any other receipt isn't", () => {
    expect(readFileNames(["photo.jpg", "receipt-2651990000000000900001.pdf", "receipt-2651990000000000900001.html", "approval-2651990000000000900001.pdf"])).toEqual({ slots: { photo: ["photo.jpg"] }, problems: [] });
    expect(readFileNames(["receipt.pdf"]).problems).toHaveLength(1);
  });
});
