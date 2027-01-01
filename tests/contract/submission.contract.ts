import { describe, expect, it } from "vitest";
import { ApiConflictError, ApiForbiddenError, ApiNotFoundError, ApiValidationError } from "@bc/api-client";
import type { DocumentReport } from "@bc/contracts";
import { formFingerprint } from "@bc/core";
import { details } from "./fixtures.js";
import type { MakeWorld } from "./world.js";

const location = { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" }, village: { id: "5501", name: "Airoli" } };
const complete: DocumentReport = {
  folderFound: true,
  slots: ["photo", "photo_proof:aadhaar", "address_proof:aadhaar", "application_form", "legal:affidavit"],
  fileProblems: 0,
  signatures: { scan: "0123456789abcdef", boxes: { old_name: "signed", new_name: "signed" } },
};
const account = { username: "burhani", salutation: "MR" as const, dateOfBirth: "15/08/1970", gender: "M" as const, email: "Owner@Example.com" };

// Spec 0005 AC 13 (server side), for any backend.
export function submissionContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: submitting`, () => {
    async function ready() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      const applicant = await api.reportDocuments(created.id, complete);
      expect(applicant.stage).toBe("ready_to_submit");
      return { world, api, applicant };
    }

    it("creates named batches and lists them newest first", async () => {
      const { api, applicant } = await ready();
      const first = await api.createBatch([applicant.id]);
      const second = await api.createBatch([applicant.id]);
      expect(first.name).toMatch(/^Batch \d{1,2} [A-Z][a-z]{2}$/);
      expect(second.name).toBe(`${first.name} (2)`);
      expect(first.createdBy?.name).toBe("Ilyas");
      expect((await api.listBatches()).map((b) => b.id)).toEqual([second.id, first.id]);
    });

    it("takes an applicant through to Submitted, keeping its batch and ID", async () => {
      const { api, applicant } = await ready();
      const batch = await api.createBatch([applicant.id]);
      await api.reportSubmission(applicant.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(applicant.id, { type: "creating" });
      await api.reportSubmission(applicant.id, { type: "created", applicationId: "1234567", districtId: "517" });
      const done = await api.reportSubmission(applicant.id, { type: "submitted" });
      expect(done).toMatchObject({ stage: "submitted", batchId: batch.id, applicationId: "1234567", portal: { districtId: "517", serviceId: "2239" } });
      expect(done.version).toBe(applicant.version);
      const listed = (await api.listApplicants()).find((a) => a.id === applicant.id)!;
      expect(listed).toMatchObject({ stage: "submitted", batchId: batch.id, applicationId: "1234567" });
      expect(listed).not.toHaveProperty("portal");
    });

    // Spec 0009
    it("allows editing until the portal has the application, then refuses", async () => {
      const { api, applicant } = await ready();
      const edited = await api.updateApplicant(applicant.id, { ...applicant.details, address: "14 SHANTI NAGAR, THANE" }, applicant.version);
      expect(edited.details.address).toBe("14 SHANTI NAGAR, THANE");
      expect(edited.stage).toBe("preparing"); // the printed form no longer matches
      expect((await api.markFormGenerated(applicant.id, formFingerprint(edited.details))).stage).toBe("ready_to_submit");
      const batch = await api.createBatch([applicant.id]);
      await api.reportSubmission(applicant.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(applicant.id, { type: "creating" });
      const created = await api.reportSubmission(applicant.id, { type: "created", applicationId: "1234567", districtId: "517" });
      const refused = await api.updateApplicant(applicant.id, { ...created.details, address: "16 SHANTI NAGAR, THANE" }, created.version).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(ApiValidationError);
      expect((refused as Error).message).toBe("This application is already on the portal (1234567); its details can't be changed here.");
    });

    it("refuses a second, different application ID", async () => {
      const { api, applicant } = await ready();
      const batch = await api.createBatch([applicant.id]);
      await api.reportSubmission(applicant.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(applicant.id, { type: "creating" });
      await api.reportSubmission(applicant.id, { type: "created", applicationId: "111", districtId: "517" });
      await expect(api.reportSubmission(applicant.id, { type: "created", applicationId: "222", districtId: "517" })).rejects.toBeInstanceOf(ApiConflictError);
    });

    it("sends failures to Needs fix and won't retry one that may exist", async () => {
      const { api, applicant } = await ready();
      const batch = await api.createBatch([applicant.id]);
      await api.reportSubmission(applicant.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(applicant.id, { type: "creating" });
      const unsure = await api.reportSubmission(applicant.id, { type: "failed", reason: "May have been created on the portal; check before retrying.", action: "check_portal" });
      expect(unsure).toMatchObject({ stage: "needs_fix", needsFix: { action: "check_portal" } });
      // Spec 0009: it may be on the portal, so no edits until that's settled.
      await expect(api.updateApplicant(applicant.id, { ...unsure.details, address: "16 SHANTI NAGAR, THANE" }, unsure.version)).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.reportSubmission(applicant.id, { type: "started", batchId: batch.id })).rejects.toBeInstanceOf(ApiValidationError);
      const cleared = await api.reportSubmission(applicant.id, { type: "not_created" });
      expect(cleared.stage).toBe("ready_to_submit");
    });

    it("rejects malformed events", async () => {
      const { api, applicant } = await ready();
      await expect(api.reportSubmission(applicant.id, { type: "created", applicationId: "1", districtId: "2", path: "/x" } as never)).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("needs the submit permission", async () => {
      const { world, applicant } = await ready();
      const viewerWorld = world;
      const staff = await viewerWorld.as("staff@example.com", "staff");
      // Staff may submit by default; a role without it may not (checked with a custom role below).
      await expect(staff.createBatch([applicant.id])).resolves.toBeTruthy();
      const limited = await makeWorld({ roles: { owner: { label: "Owner", permissions: { "applicants.view": "all", "applicants.create": "all", "users.manage": "all", "settings.manage": "all" } }, staff: { label: "Viewer", permissions: { "applicants.view": "all" } } } });
      const owner = await limited.as(limited.ownerEmail);
      const created = await owner.createApplicant(details());
      await expect(owner.createBatch([created.id])).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });

  describe(`${name}: Portal account settings`, () => {
    it("is empty until an Owner saves it, then everyone can read it", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail, "owner", "Ilyas");
      expect(await owner.getPortalAccount()).toBeUndefined();
      const saved = await owner.savePortalAccount(account);
      expect(saved).toMatchObject({ ...account, email: "owner@example.com", updatedBy: { name: "Ilyas" } });
      const staff = await world.as("staff@example.com", "staff");
      expect(await staff.getPortalAccount()).toMatchObject({ username: "burhani", dateOfBirth: "15/08/1970" });
    });

    it("only an Owner may change it", async () => {
      const world = await makeWorld();
      const staff = await world.as("staff@example.com", "staff");
      await expect(staff.savePortalAccount(account)).rejects.toBeInstanceOf(ApiForbiddenError);
    });

    it("explains invalid details per field", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      const error = await owner.savePortalAccount({ ...account, dateOfBirth: "1970-08-15", email: "nope" }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiValidationError);
      expect(Object.keys((error as ApiValidationError).errors).sort()).toEqual(["dateOfBirth", "email"]);
    });
  });
}

// Spec 0006 AC 9, for any backend.
export function paymentContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: paying`, () => {
    async function submittedApplicant() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      const ready = await api.reportDocuments(created.id, complete);
      const batch = await api.createBatch([ready.id]);
      await api.reportSubmission(ready.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(ready.id, { type: "creating" });
      await api.reportSubmission(ready.id, { type: "created", applicationId: "2651990000000000978808", districtId: "519" });
      const submitted = await api.reportSubmission(ready.id, { type: "submitted" });
      return { world, api, submitted };
    }

    it("moves a submitted application to Paid with the portal's date, once", async () => {
      const { api, submitted } = await submittedApplicant();
      const paid = await api.recordPayment(submitted.id, { paidOn: "12/12/2026", amount: 500, reference: "MH-123" });
      expect(paid).toMatchObject({ stage: "paid", payment: { paidOn: "12/12/2026", amount: 500, reference: "MH-123", recordedBy: { name: "Ilyas" } } });
      expect(paid.version).toBe(submitted.version);
      const again = await api.recordPayment(submitted.id, { paidOn: "13/12/2026" });
      expect(again.payment?.paidOn).toBe("12/12/2026");
      expect((await api.listApplicants()).find((a) => a.id === submitted.id)).toMatchObject({ stage: "paid" });
    });

    it("moves an application in Needs fix to Paid when the portal shows it paid", async () => {
      const { api, submitted } = await submittedApplicant();
      await api.changeApplication(submitted.id);
      await api.reportSubmission(submitted.id, { type: "started", batchId: (await api.createBatch([submitted.id])).id });
      const failed = await api.reportSubmission(submitted.id, { type: "failed", reason: "Updating stopped: the form wasn't added.", action: "retry_automation" });
      expect(failed.stage).toBe("needs_fix");
      const paid = await api.recordPayment(submitted.id, { paidOn: "12/12/2026" });
      expect(paid).toMatchObject({ stage: "paid", applicationId: "2651990000000000978808" });
      expect(paid).not.toHaveProperty("needsFix");
      expect(paid).not.toHaveProperty("portalUpdate");
    });

    it("refuses unsubmitted applications and malformed payments", async () => {
      const { api, submitted } = await submittedApplicant();
      await expect(api.recordPayment(submitted.id, { paidOn: "2026-12-12" })).rejects.toBeInstanceOf(ApiValidationError);
      const other = await api.createApplicant(details());
      await expect(api.recordPayment(other.id, { paidOn: "12/12/2026" })).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("needs the pay permission", async () => {
      const limited = await makeWorld({ roles: { owner: { label: "Owner", permissions: { "applicants.view": "all", "applicants.create": "all", "users.manage": "all", "settings.manage": "all" } }, staff: { label: "Viewer", permissions: { "applicants.view": "all" } } } });
      const owner = await limited.as(limited.ownerEmail);
      const created = await owner.createApplicant(details());
      await expect(owner.recordPayment(created.id, { paidOn: "12/12/2026" })).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });
}

// Spec 0010, for any backend.
export function changeContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: changing a submitted application`, () => {
    async function submittedApplicant() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      const ready = await api.reportDocuments(created.id, complete);
      const batch = await api.createBatch([ready.id]);
      await api.reportSubmission(ready.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(ready.id, { type: "creating" });
      await api.reportSubmission(ready.id, { type: "created", applicationId: "2651990000000000979016", districtId: "519" });
      const submitted = await api.reportSubmission(ready.id, { type: "submitted" });
      return { world, api, submitted, batchId: batch.id };
    }

    it("sends it back to Ready to submit marked for an update, editable, then Submitted again with the same ID", async () => {
      const { api, submitted, batchId } = await submittedApplicant();
      const changed = await api.changeApplication(submitted.id);
      expect(changed).toMatchObject({ stage: "ready_to_submit", applicationId: "2651990000000000979016", batchId, portalUpdate: { edited: false, requestedBy: { name: "Ilyas" } } });
      expect((await api.listApplicants()).find((a) => a.id === submitted.id)).toMatchObject({ stage: "ready_to_submit", updateOnPortal: { edited: false } });
      const edited = await api.updateApplicant(submitted.id, { ...changed.details, reason: "DUE TO MARRIAGE" }, changed.version);
      expect(edited.portalUpdate?.edited).toBe(true);
      const regenerated = await api.markFormGenerated(submitted.id, formFingerprint(edited.details));
      expect(regenerated.stage).toBe("ready_to_submit");
      await expect(api.cancelChange(submitted.id)).rejects.toBeInstanceOf(ApiValidationError);
      await api.reportSubmission(submitted.id, { type: "started", batchId: (await api.createBatch([submitted.id])).id });
      const done = await api.reportSubmission(submitted.id, { type: "submitted" });
      expect(done).toMatchObject({ stage: "submitted", applicationId: "2651990000000000979016", batchId });
      expect(done).not.toHaveProperty("portalUpdate");
    });

    it("can be cancelled while nothing was edited", async () => {
      const { api, submitted } = await submittedApplicant();
      await api.changeApplication(submitted.id);
      expect(await api.cancelChange(submitted.id)).toMatchObject({ stage: "submitted" });
      expect((await api.listApplicants()).find((a) => a.id === submitted.id)).not.toHaveProperty("updateOnPortal");
    });

    it("refuses paid and unsubmitted applications", async () => {
      const { api, submitted } = await submittedApplicant();
      await api.recordPayment(submitted.id, { paidOn: "12/12/2026" });
      const refused = await api.changeApplication(submitted.id).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(ApiValidationError);
      expect((refused as Error).message).toBe("This application is paid; it can't be changed.");
      const other = await api.createApplicant(details());
      await expect(api.changeApplication(other.id)).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("needs the submit permission", async () => {
      const limited = await makeWorld({ roles: { owner: { label: "Owner", permissions: { "applicants.view": "all", "applicants.create": "all", "users.manage": "all", "settings.manage": "all" } }, staff: { label: "Viewer", permissions: { "applicants.view": "all" } } } });
      const owner = await limited.as(limited.ownerEmail);
      const created = await owner.createApplicant(details());
      await expect(owner.changeApplication(created.id)).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });
}

// Spec 0011, for any backend.
export function archiveContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: archiving`, () => {
    async function readyApplicant() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      const ready = await api.reportDocuments(created.id, complete);
      return { world, api, ready };
    }

    it("hides it from the list, shows it in the archived list, and restores it as it was", async () => {
      const { api, ready } = await readyApplicant();
      const archived = await api.archiveApplicant(ready.id, "Duplicate entry");
      expect(archived).toMatchObject({ stage: "ready_to_submit", archived: { reason: "Duplicate entry", by: { name: "Ilyas" } } });
      expect((await api.listApplicants()).map((a) => a.id)).not.toContain(ready.id);
      expect((await api.listApplicants({ archived: true })).map((a) => a.id)).toEqual([ready.id]);
      expect(await api.getApplicant(ready.id)).toMatchObject({ archived: { reason: "Duplicate entry" } });
      await expect(api.archiveApplicant(ready.id)).rejects.toBeInstanceOf(ApiValidationError);
      const restored = await api.restoreApplicant(ready.id);
      expect(restored).not.toHaveProperty("archived");
      expect(restored).toMatchObject({ stage: "ready_to_submit", details: ready.details });
      expect((await api.listApplicants()).map((a) => a.id)).toContain(ready.id);
      expect(await api.listApplicants({ archived: true })).toEqual([]);
    });

    it("keeps an archived applicant read-only and out of batches", async () => {
      const { api, ready } = await readyApplicant();
      const archived = await api.archiveApplicant(ready.id);
      await expect(api.updateApplicant(ready.id, { ...ready.details, address: "1 NEW ROAD, THANE" }, archived.version)).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.createBatch([ready.id])).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.markFormGenerated(ready.id, formFingerprint(ready.details))).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.reportDocuments(ready.id, complete)).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("lets Staff archive but not see archived applicants or restore them", async () => {
      const { world, ready } = await readyApplicant();
      const staff = await world.as("huzaifa@example.com", "staff", "Huzaifa");
      await staff.archiveApplicant(ready.id);
      await expect(staff.listApplicants({ archived: true })).rejects.toBeInstanceOf(ApiForbiddenError);
      await expect(staff.restoreApplicant(ready.id)).rejects.toBeInstanceOf(ApiForbiddenError);
    });

    it("refuses while the app is submitting it, and a bad reason", async () => {
      const { api, ready } = await readyApplicant();
      await expect(api.archiveApplicant(ready.id, "<script>")).rejects.toBeInstanceOf(ApiValidationError);
      await api.reportSubmission(ready.id, { type: "started", batchId: (await api.createBatch([ready.id])).id });
      await expect(api.archiveApplicant(ready.id)).rejects.toBeInstanceOf(ApiValidationError);
    });
  });
}

// Spec 0012, for any backend.
export function dgpsContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: DGPS's decision`, () => {
    async function paidApplicant() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      const ready = await api.reportDocuments(created.id, complete);
      const batch = await api.createBatch([ready.id]);
      await api.reportSubmission(ready.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(ready.id, { type: "creating" });
      await api.reportSubmission(ready.id, { type: "created", applicationId: "2651990000000000978808", districtId: "519" });
      const submitted = await api.reportSubmission(ready.id, { type: "submitted" });
      const paid = await api.recordPayment(submitted.id, { paidOn: "12/12/2026" });
      return { world, api, paid };
    }

    it("approved: moves to Approved with the registration number, once", async () => {
      const { api, paid } = await paidApplicant();
      expect(await api.reportDgpsAnswer(paid.id, { outcome: "pending", message: "Your application is in process" })).toMatchObject({ stage: "paid", dgps: { outcome: "pending" } });
      const approved = await api.reportDgpsAnswer(paid.id, { outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS." });
      expect(approved).toMatchObject({ stage: "approved", dgps: { outcome: "approved", registrationNumber: "M-26516837" }, updatedBy: { name: "DGPS check" } });
      expect((await api.listApplicants()).find((a) => a.id === paid.id)).toMatchObject({ stage: "approved", dgps: { registrationNumber: "M-26516837" } });
      expect(await api.reportDgpsAnswer(paid.id, { outcome: "pending" })).toMatchObject({ stage: "approved" });
      // A later payment check leaves it alone.
      expect(await api.recordPayment(paid.id, { paidOn: "12/12/2026" })).toMatchObject({ stage: "approved" });
      // Spec 0013: printed in the gazette.
      const published = await api.reportDgpsAnswer(paid.id, { outcome: "approved", registrationNumber: "M-26516837", message: "Your application approved by DGPS.", gazetteBatch: "3389" });
      expect(published).toMatchObject({ stage: "published", gazette: { batch: "3389" }, dgps: { decidedAt: approved.dgps!.decidedAt } });
      expect((await api.listApplicants()).find((a) => a.id === paid.id)).toMatchObject({ stage: "published", gazette: { batch: "3389" } });
      expect(await api.recordPayment(paid.id, { paidOn: "12/12/2026" })).toMatchObject({ stage: "published" });
      await expect(api.reportDgpsAnswer(paid.id, { outcome: "pending", gazetteBatch: "3389" })).rejects.toBeInstanceOf(ApiValidationError);
    });

    // Spec 0023.
    it("remembers whose gazette pages are made, and can undo it", async () => {
      const { api, paid } = await paidApplicant();
      const listed = async () => (await api.listApplicants()).find((a) => a.id === paid.id)!;
      await expect(api.markGazettePages([paid.id], true)).rejects.toBeInstanceOf(ApiValidationError); // not published
      await api.reportDgpsAnswer(paid.id, { outcome: "approved", registrationNumber: "M-26516837", message: "Approved.", gazetteBatch: "3389" });
      expect(await listed()).not.toHaveProperty("gazettePages");
      await api.markGazettePages([paid.id, paid.id], true);
      expect(await listed()).toMatchObject({ stage: "published", gazettePages: { at: expect.any(String), by: { name: "Ilyas" } } });
      await api.markGazettePages([paid.id], false);
      expect(await listed()).not.toHaveProperty("gazettePages");
      await expect(api.markGazettePages([], true)).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.markGazettePages(["nobody"], true)).rejects.toBeInstanceOf(ApiNotFoundError);
    });

    // Spec 0027.
    it("remembers whose approval pages are printed, through publication, and can undo it", async () => {
      const { api, paid } = await paidApplicant();
      const listed = async () => (await api.listApplicants()).find((a) => a.id === paid.id)!;
      await expect(api.markApprovalPages([paid.id], true)).rejects.toBeInstanceOf(ApiValidationError); // not approved
      const answer = { outcome: "approved" as const, registrationNumber: "M-26516837", message: "Approved." };
      await api.reportDgpsAnswer(paid.id, answer);
      expect(await listed()).not.toHaveProperty("approvalPage");
      await api.markApprovalPages([paid.id, paid.id], true);
      expect(await listed()).toMatchObject({ stage: "approved", approvalPage: { at: expect.any(String), by: { name: "Ilyas" } } });
      await api.reportDgpsAnswer(paid.id, { ...answer, gazetteBatch: "3389" });
      expect(await listed()).toMatchObject({ stage: "published", approvalPage: { by: { name: "Ilyas" } } });
      await api.markApprovalPages([paid.id], false);
      expect(await listed()).not.toHaveProperty("approvalPage");
      await expect(api.markApprovalPages([], true)).rejects.toBeInstanceOf(ApiValidationError);
      await expect(api.markApprovalPages(["nobody"], true)).rejects.toBeInstanceOf(ApiNotFoundError);
    });

    it("rejected: Needs fix with DGPS's message", async () => {
      const { api, paid } = await paidApplicant();
      const rejected = await api.reportDgpsAnswer(paid.id, { outcome: "rejected", message: "Your application rejected by DGPS. Reason: photo unclear" });
      expect(rejected).toMatchObject({ stage: "needs_fix", needsFix: { reason: "Rejected by DGPS: Your application rejected by DGPS. Reason: photo unclear", fromStage: "paid" } });
    });

    it("refuses unpaid applicants and malformed answers", async () => {
      const { api, paid } = await paidApplicant();
      await expect(api.reportDgpsAnswer(paid.id, { outcome: "approved", message: "x" })).rejects.toBeInstanceOf(ApiValidationError);
      const other = await api.createApplicant(details({ location }));
      await expect(api.reportDgpsAnswer(other.id, { outcome: "pending" })).rejects.toBeInstanceOf(ApiValidationError);
    });

    it("keeps the last check's summary", async () => {
      const { api } = await paidApplicant();
      expect(await api.lastDgpsCheck()).toBeNull();
      const run = { at: "2026-12-17T01:35:00.000Z", trigger: "automatic" as const, ok: true, approved: 1, rejected: 0, pending: 2, unreadable: 0, remaining: 0 };
      await api.saveDgpsCheck(run);
      expect(await api.lastDgpsCheck()).toEqual(run);
      await expect(api.saveDgpsCheck({ ...run, approved: -1 })).rejects.toBeInstanceOf(ApiValidationError);
    });
  });
}

// Spec 0014, for any backend.
export function serialContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: Sr. No.`, () => {
    it("numbers new applicants 1, 2, 3 in the order they're added, and keeps the number", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const before = Math.max(0, ...(await api.listApplicants()).map((a) => a.serial ?? 0));
      const a = await api.createApplicant(details({ location }));
      const b = await api.createApplicant(details({ location }));
      expect([a.serial, b.serial]).toEqual([before + 1, before + 2]);
      expect((await api.listApplicants()).find((x) => x.id === b.id)?.serial).toBe(before + 2);
      const edited = await api.updateApplicant(a.id, { ...a.details, address: "1 NEW ROAD, MUMBAI" }, a.version);
      expect(edited.serial).toBe(before + 1);
      const archived = await api.archiveApplicant(b.id);
      expect(archived.serial).toBe(before + 2);
      expect((await api.createApplicant(details({ location }))).serial).toBe(before + 3);
    });
  });
}

// Spec 0025, for any backend.
export function fileAgainContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: filing again after a DGPS rejection`, () => {
    const OLD = "2651990000000000900001";
    async function rejectedApplicant() {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas");
      const created = await api.createApplicant(details({ location }));
      await api.markFormGenerated(created.id, formFingerprint(created.details));
      await api.reportDocuments(created.id, { ...complete, contents: "a".repeat(64) });
      const batch = await api.createBatch([created.id]);
      await api.reportSubmission(created.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(created.id, { type: "creating" });
      await api.reportSubmission(created.id, { type: "created", applicationId: OLD, districtId: "517" });
      await api.reportSubmission(created.id, { type: "submitted" });
      await api.recordPayment(created.id, { paidOn: "12/12/2026", reference: "MH-1" });
      const rejected = await api.reportDgpsAnswer(created.id, { outcome: "rejected", message: "Photo unclear" });
      return { world, api, rejected };
    }

    it("files a new application from the same row, keeping the old one", async () => {
      const { api, rejected } = await rejectedApplicant();
      await api.reportDocuments(rejected.id, { ...complete, contents: "b".repeat(64) });
      const next = await api.fileAgain(rejected.id);
      expect(next).toMatchObject({ id: rejected.id, serial: rejected.serial, stage: "ready_to_submit", version: rejected.version + 1 });
      expect(next).not.toHaveProperty("portal");
      expect(next.earlier).toMatchObject([{ applicationId: OLD, payment: { reference: "MH-1" }, rejection: { message: "Photo unclear" }, filedAgainBy: { name: "Ilyas" } }]);
      const listed = (await api.listApplicants()).find((a) => a.id === next.id)!;
      expect(listed).toMatchObject({ stage: "ready_to_submit", filedAgain: { count: 1, reason: "Photo unclear", applicationIds: [OLD] } });
      expect(listed).not.toHaveProperty("earlier");
      expect(listed).not.toHaveProperty("applicationId");

      const batch = await api.createBatch([next.id]);
      await api.reportSubmission(next.id, { type: "started", batchId: batch.id });
      await api.reportSubmission(next.id, { type: "creating" });
      await api.reportSubmission(next.id, { type: "created", applicationId: "2651990000000000900002", districtId: "517" });
      expect(await api.reportSubmission(next.id, { type: "submitted" })).toMatchObject({ stage: "submitted", batchId: batch.id, applicationId: "2651990000000000900002" });
    });

    it("lets a rejected application be edited, and refuses to file it while something is missing", async () => {
      const { api, rejected } = await rejectedApplicant();
      const edited = await api.updateApplicant(rejected.id, { ...rejected.details, address: "14 SHANTI NAGAR, THANE" }, rejected.version);
      expect(edited).toMatchObject({ stage: "needs_fix", applicationId: OLD });
      const refused = await api.fileAgain(rejected.id).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(ApiValidationError);
      expect((refused as Error).message).toMatch(/Generate it again/);
      await api.markFormGenerated(rejected.id, formFingerprint(edited.details));
      expect(await api.fileAgain(rejected.id)).toMatchObject({ stage: "ready_to_submit" });
    });

    it("refuses anything DGPS didn't reject, and people who can't submit", async () => {
      const { api, rejected } = await rejectedApplicant();
      const other = await api.createApplicant(details());
      await expect(api.fileAgain(other.id)).rejects.toBeInstanceOf(ApiValidationError);
      await api.fileAgain(rejected.id);
      await expect(api.fileAgain(rejected.id)).rejects.toBeInstanceOf(ApiValidationError);
      const limited = await makeWorld({ roles: { owner: { label: "Owner", permissions: { "applicants.view": "all", "applicants.create": "all", "users.manage": "all", "settings.manage": "all" } }, staff: { label: "Viewer", permissions: { "applicants.view": "all" } } } });
      const owner = await limited.as(limited.ownerEmail);
      await expect(owner.fileAgain((await owner.createApplicant(details())).id)).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });
}
