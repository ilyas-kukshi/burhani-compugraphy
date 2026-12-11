import { describe, expect, it } from "vitest";
import { ApiForbiddenError, ApiSignInRequired, ApiValidationError } from "@bc/api-client";
import type { DocumentReport } from "@bc/contracts";
import { evaluateDocuments, formFingerprint, newVerifier, pkceChallenge } from "@bc/core";
import { details, SCOPED_STAFF } from "./fixtures.js";
import type { MakeWorld } from "./world.js";

const SCAN = "0123456789abcdef";
const complete: DocumentReport = {
  folderFound: true,
  slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"],
  fileProblems: 0,
  signatures: { scan: SCAN, boxes: { old_name: "signed", new_name: "signed" } },
};

// Spec 0004 AC 4, 13, 14 (server side) and AC 9's code exchange, for any backend.
export function documentsContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: documents`, () => {
    async function preparedApplicant(over = {}) {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details(over));
      const marked = await api.markFormGenerated(created.id, formFingerprint(created.details));
      return { world, api, applicant: marked };
    }

    it("moves an applicant to Ready to submit once the documents pass, without changing its version", async () => {
      const { api, applicant } = await preparedApplicant();
      const after = await api.reportDocuments(applicant.id, complete);
      expect(after.stage).toBe("ready_to_submit");
      expect(after.version).toBe(applicant.version);
      expect(after.documents?.report).toEqual(complete);
    });

    it("shows the counts on the Preparing checklist while something's missing", async () => {
      const { api, applicant } = await preparedApplicant();
      const after = await api.reportDocuments(applicant.id, { ...complete, slots: complete.slots.filter((s) => s !== "photo") });
      expect(after.stage).toBe("preparing");
      expect(after.checklist?.documents).toMatchObject({ linked: true });
      expect(after.checklist!.documents.checked).toBeLessThan(after.checklist!.documents.total);
      const listed = (await api.listApplicants()).find((a) => a.id === applicant.id)!;
      expect(listed).not.toHaveProperty("documents");
      expect(listed.checklist?.documents.linked).toBe(true);
    });

    it("records who confirmed a warning, and the applicant becomes ready", async () => {
      const { api, applicant } = await preparedApplicant();
      const noLegal = { ...complete, slots: complete.slots.filter((s) => s !== "legal:affidavit") };
      const reported = await api.reportDocuments(applicant.id, noLegal);
      expect(reported.stage).toBe("preparing");
      // The fixture's middle name changes too, so there are two warnings.
      const warnings = evaluateDocuments({ details: reported.details, report: noLegal, confirmations: [], marks: [] }).checks.filter((c) => c.rule);
      expect(warnings.map((w) => w.rule)).toEqual(["no_legal_document", "middle_name_without_affidavit"]);
      const first = await api.confirmWarning(applicant.id, { rule: warnings[0]!.rule!, fingerprint: warnings[0]!.fingerprint! });
      expect(first.documents?.confirmations).toEqual([expect.objectContaining({ rule: "no_legal_document", by: expect.objectContaining({ name: "Ilyas" }) })]);
      expect(first.stage).toBe("preparing");
      const confirmed = await api.confirmWarning(applicant.id, { rule: warnings[1]!.rule!, fingerprint: warnings[1]!.fingerprint! });
      expect(confirmed.stage).toBe("ready_to_submit");
    });

    it("records the operator's decision on an unclear signature", async () => {
      const { api, applicant } = await preparedApplicant();
      await api.reportDocuments(applicant.id, { ...complete, signatures: { scan: SCAN, boxes: { old_name: "signed", new_name: "unclear" } } });
      const marked = await api.markSignature(applicant.id, { box: "new_name", scan: SCAN, signed: true });
      expect(marked.documents?.signatureMarks).toEqual([expect.objectContaining({ box: "new_name", signed: true })]);
      expect(marked.stage).toBe("ready_to_submit");
    });

    it("puts the applicant in Needs fix while its folder is missing", async () => {
      const { api, applicant } = await preparedApplicant();
      const missing = await api.reportDocuments(applicant.id, { ...complete, folderFound: false });
      expect(missing).toMatchObject({ stage: "needs_fix", needsFix: { action: "relink_folder" } });
      expect((await api.reportDocuments(applicant.id, complete)).stage).toBe("ready_to_submit");
    });

    it("refuses anything that looks like a file or path", async () => {
      const { api, applicant } = await preparedApplicant();
      await expect(api.reportDocuments(applicant.id, { ...complete, slots: ["photo.jpg"] } as unknown as DocumentReport)).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.reportDocuments(applicant.id, { ...complete, path: "/Users/x" } as unknown as DocumentReport)).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("needs permission to change documents", async () => {
      const world = await makeWorld({ roles: { ...SCOPED_STAFF, staff: { label: "Viewer", permissions: { "applicants.view": "all" } } } });
      const owner = await world.as(world.ownerEmail);
      const viewer = await world.as("viewer@example.com", "staff");
      const created = await owner.createApplicant(details());
      await expect(viewer.reportDocuments(created.id, complete)).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });

  describe(`${name}: desktop sign-in`, () => {
    it("trades a one-time code and the right verifier for a sign-in, once", async () => {
      const world = await makeWorld();
      const website = await world.as(world.ownerEmail, "owner", "Ilyas");
      const verifier = newVerifier();
      const code = await website.createDesktopCode(await pkceChallenge(verifier));
      const app = await world.signedOut();
      await expect(app.exchangeDesktopCode(code, newVerifier())).rejects.toBeInstanceOf(ApiSignInRequired);

      const code2 = await website.createDesktopCode(await pkceChallenge(verifier));
      const session = await app.exchangeDesktopCode(code2, verifier);
      expect(session.person.name).toBe("Ilyas");
      expect((await app.getSession()).person.name).toBe("Ilyas");
      await expect((await world.signedOut()).exchangeDesktopCode(code2, verifier)).rejects.toBeInstanceOf(ApiSignInRequired);
    });

    it("needs a signed-in website to make a code", async () => {
      const world = await makeWorld();
      await expect((await world.signedOut()).createDesktopCode(await pkceChallenge(newVerifier()))).rejects.toBeInstanceOf(ApiSignInRequired);
    });
  });
}
