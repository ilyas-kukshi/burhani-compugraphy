import { describe, expect, it } from "vitest";
import { confirmationProblem, reportProblem, signatureMarkProblem } from "./report.js";

const ok = { folderFound: true, slots: ["photo", "photo_proof:pan"], fileProblems: 0, signatures: { scan: "0123456789abcdef", boxes: { old_name: "signed" } } };

// Spec 0004 AC 14: nothing that looks like a file or path gets through.
describe("document report checks", () => {
  it("accepts a well-formed report", () => {
    expect(reportProblem(ok)).toBeUndefined();
    expect(reportProblem({ folderFound: false, slots: [], fileProblems: 0 })).toBeUndefined();
  });

  it("refuses extra fields, unknown slots, repeats, file names and paths", () => {
    expect(reportProblem({ ...ok, path: "/Users/x/Anita" })).toBeDefined();
    expect(reportProblem({ ...ok, slots: ["photo.jpg"] })).toBeDefined();
    expect(reportProblem({ ...ok, slots: ["photo", "photo"] })).toBeDefined();
    expect(reportProblem({ ...ok, fileProblems: -1 })).toBeDefined();
    expect(reportProblem({ ...ok, signatures: { scan: "/Users/x/application-form.pdf", boxes: {} } })).toBeDefined();
    expect(reportProblem({ ...ok, signatures: { ...ok.signatures, image: "data:image/png;base64,AAAA" } })).toBeDefined();
    expect(reportProblem({ ...ok, signatures: { scan: ok.signatures.scan, boxes: { old_name: "maybe" } } })).toBeDefined();
  });

  it("checks confirmations and signature marks the same way", () => {
    expect(confirmationProblem({ rule: "no_legal_document", fingerprint: "0123456789abcdef" })).toBeUndefined();
    expect(confirmationProblem({ rule: "anything", fingerprint: "0123456789abcdef" })).toBeDefined();
    expect(signatureMarkProblem({ box: "new_name", scan: "0123456789abcdef", signed: true })).toBeUndefined();
    expect(signatureMarkProblem({ box: "new_name", scan: "0123456789abcdef", signed: "yes" })).toBeDefined();
  });
});
