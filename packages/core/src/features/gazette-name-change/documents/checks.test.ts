import { describe, expect, it } from "vitest";
import type { DocumentReport, SignatureMark, SlotId, WarningConfirmation } from "@bc/contracts";
import { makeDetails } from "../applicant/testing.js";
import { evaluateDocuments, type DocumentsInput } from "./checks.js";
import { fingerprintOf } from "./fingerprints.js";

const FULL: SlotId[] = ["photo", "photo_proof:aadhaar", "address_proof:electricity-bill", "application_form", "legal:affidavit"];
const SIGNED = { scan: "scan1", boxes: { old_name: "signed", new_name: "signed" } } as const;
const report = (over: Partial<DocumentReport> = {}): DocumentReport => ({ folderFound: true, slots: FULL, fileProblems: 0, signatures: SIGNED, ...over });
const by = { id: "u1", name: "Ilyas" };

const run = (over: Partial<DocumentsInput> = {}) =>
  evaluateDocuments({ details: makeDetails(), report: report(), confirmations: [], marks: [], ...over });
const check = (r: ReturnType<typeof run>, id: string) => r.checks.find((c) => c.id === id);

// Spec 0004 AC 2
describe("blocking checks", () => {
  it("passes a complete set", () => {
    const r = run();
    expect(r.complete).toBe(true);
    expect(r.checked).toBe(r.total);
  });

  it("needs a photo, a photo proof, an address proof and an application form", () => {
    const missing = run({ report: report({ slots: ["photo_proof:aadhaar", "photo_proof:pan", "legal:affidavit"] }) });
    expect(check(missing, "photo")).toMatchObject({ status: "problem", message: "No photo. Add photo.jpg." });
    expect(check(missing, "address_proof")?.status).toBe("problem");
    expect(check(missing, "application_form")?.status).toBe("problem");
    expect(missing.complete).toBe(false);
  });

  // Spec 0026
  it("takes several photo proofs and address proofs, and needs at least one of each", () => {
    const several = run({ report: report({ slots: [...FULL, "photo_proof:pan", "photo_proof:passport", "address_proof:aadhaar"] }) });
    expect(check(several, "photo_proof")).toEqual({ id: "photo_proof", label: "Photo proof", status: "ok" });
    expect(check(several, "address_proof")).toEqual({ id: "address_proof", label: "Address proof", status: "ok" });
    expect(several.complete).toBe(true);
    const none = run({ report: report({ slots: ["photo", "application_form"] }) });
    expect(check(none, "photo_proof")?.message).toMatch(/^No photo proof/);
    expect(check(none, "address_proof")?.message).toMatch(/^No address proof/);
  });

  it("blocks while any file needs fixing", () => {
    expect(check(run({ report: report({ fileProblems: 2 }) }), "files")).toMatchObject({ status: "problem", message: "2 files need fixing (listed below)." });
  });
});

describe("signatures", () => {
  it("needs the old- and new-name signatures, and the guardian's for a minor", () => {
    expect(run().checks.filter((c) => c.box).map((c) => c.box)).toEqual(["old_name", "new_name"]);
    const minor = run({ details: makeDetails({ minor: true }), report: report({ slots: [...FULL, "age_proof:birth-certificate"] }) });
    expect(check(minor, "signature:guardian")).toMatchObject({ status: "problem", message: "Not checked yet." });
  });

  it("blocks an empty box", () => {
    const r = run({ report: report({ signatures: { scan: "s", boxes: { old_name: "signed", new_name: "empty" } } }) });
    expect(check(r, "signature:new_name")).toMatchObject({ status: "problem", message: "The new-name signature is missing." });
  });

  it("asks the operator about an unclear box, and follows their mark for that scan only", () => {
    const unclear = report({ signatures: { scan: "s1", boxes: { old_name: "signed", new_name: "unclear" } } });
    expect(check(run({ report: unclear }), "signature:new_name")?.status).toBe("decide");
    const mark = (signed: boolean, scan = "s1"): SignatureMark => ({ box: "new_name", scan, signed, by, at: "2026-12-12T00:00:00Z" });
    expect(check(run({ report: unclear, marks: [mark(true)] }), "signature:new_name")).toMatchObject({ status: "ok", by: "Ilyas" });
    expect(check(run({ report: unclear, marks: [mark(false)] }), "signature:new_name")?.status).toBe("problem");
    expect(check(run({ report: unclear, marks: [mark(true, "older-scan")] }), "signature:new_name")?.status).toBe("decide");
  });

  it("doesn't check signatures until there's an application form", () => {
    expect(run({ report: report({ slots: ["photo"] }) }).checks.some((c) => c.box)).toBe(false);
  });
});

describe("warnings to confirm", () => {
  const warnings = (r: ReturnType<typeof run>) => r.checks.filter((c) => c.rule).map((c) => c.rule);

  it("doesn't ask about a missing legal document when the middle name stays the same (fix after spec 0015)", () => {
    const r = run({ report: report({ slots: FULL.filter((s) => s !== "legal:affidavit") }) });
    expect(warnings(r)).toEqual([]);
    expect(r.complete).toBe(true);
  });

  it("warns for a minor without an age proof, and not once there is one", () => {
    expect(warnings(run({ details: makeDetails({ minor: true }) }))).toContain("minor_without_age_proof");
    expect(warnings(run({ details: makeDetails({ minor: true }), report: report({ slots: [...FULL, "age_proof:lc-bonafide"] }) }))).not.toContain("minor_without_age_proof");
    expect(warnings(run())).not.toContain("minor_without_age_proof");
  });

  it("warns when the middle name changes without an affidavit, marriage certificate or wedding card", () => {
    const noAffidavit = report({ slots: [...FULL.filter((s) => s !== "legal:affidavit"), "legal:leaving-certificate"] });
    const changed = makeDetails({ oldName: { first: "ANITA", middle: "RAMESH", last: "DESAI" }, newName: { first: "ANITA", middle: "SURESH", last: "PATIL" } });
    const r = run({ details: changed, report: noAffidavit });
    expect(r.checks.find((c) => c.rule === "middle_name_without_affidavit")?.message).toBe(
      "The middle name changes (RAMESH → SURESH), but there's no affidavit, marriage certificate or wedding card.",
    );
    // Spec 0015: a marriage certificate (or a wedding card, which fills that place) is enough.
    const married = report({ slots: [...FULL.filter((s) => s !== "legal:affidavit"), "legal:marriage-certificate"] });
    expect(warnings(run({ details: changed, report: married }))).not.toContain("middle_name_without_affidavit");
    const same = makeDetails({ oldName: { first: "ANITA", middle: "SURESH", last: "DESAI" }, newName: { first: "ANITA", middle: "suresh", last: "PATIL" } });
    expect(warnings(run({ details: same, report: noAffidavit }))).not.toContain("middle_name_without_affidavit");
    expect(warnings(run({ details: changed }))).not.toContain("middle_name_without_affidavit");
  });

  // Spec 0004 AC 3
  it("counts a confirmed warning as done, until what it was about changes", () => {
    const noLegal = report({ slots: FULL.filter((s) => s !== "legal:affidavit") });
    const first = run({ details: makeDetails({ minor: true }), report: { ...noLegal, slots: [...noLegal.slots] } });
    const w = first.checks.find((c) => c.rule === "minor_without_age_proof")!;
    const confirm = (rule: WarningConfirmation["rule"], fingerprint: string): WarningConfirmation => ({ rule, fingerprint, by, at: "2026-12-12T00:00:00Z" });
    const after = run({ details: makeDetails({ minor: true }), report: noLegal, confirmations: [confirm(w.rule!, w.fingerprint!)] });
    expect(after.checks.find((c) => c.rule === "minor_without_age_proof")).toMatchObject({ status: "confirmed", by: "Ilyas" });
    expect(run({ details: makeDetails({ minor: true }), report: noLegal, confirmations: [confirm("minor_without_age_proof", fingerprintOf("something else"))] }).checks.find((c) => c.rule === "minor_without_age_proof")?.status).toBe("warning");
  });

  it("gives the same fingerprint for the same thing, and a different one when it changes", () => {
    expect(fingerprintOf({ a: 1, b: [2, 3] })).toBe(fingerprintOf({ b: [2, 3], a: 1 }));
    expect(fingerprintOf({ a: 1 })).not.toBe(fingerprintOf({ a: 2 }));
    expect(fingerprintOf({ a: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("every uploaded document and optional signatures (spec 0015)", () => {
  it("lists each legal document and age proof as a row, in the portal's order", () => {
    const slots: SlotId[] = [...FULL, "legal:marriage-certificate", "age_proof:lc-bonafide"];
    const r = run({ details: makeDetails({ minor: true }), report: report({ slots }) });
    const rows = r.checks.filter((c) => !c.box && !c.rule && c.id !== "files").map((c) => [c.id, c.label, c.status]);
    expect(rows).toEqual([
      ["photo", "Photo", "ok"],
      ["photo_proof", "Photo proof", "ok"],
      ["address_proof", "Address proof", "ok"],
      ["age_proof:lc-bonafide", "Age proof (LC / bonafide)", "ok"],
      ["legal:affidavit", "Affidavit", "ok"],
      ["legal:marriage-certificate", "Marriage certificate", "ok"],
      ["application_form", "Application form", "ok"],
    ]);
  });

  it("marks signature rows optional and leaves them out of the count", () => {
    const missing = run({ report: report({ signatures: { scan: "s", boxes: { old_name: "empty", new_name: "unclear" } } }) });
    expect(missing.checks.filter((c) => c.box).every((c) => c.optional)).toBe(true);
    expect(missing.complete).toBe(true);
    expect(missing.total).toBe(missing.checks.filter((c) => !c.optional).length);
    expect(missing.checked).toBe(missing.total);
    expect(run({ report: report({ signatures: undefined }) }).complete).toBe(true);
  });

  it("still needs everything else", () => {
    expect(run({ report: report({ slots: FULL.filter((s) => s !== "photo"), signatures: undefined }) }).complete).toBe(false);
  });
});
