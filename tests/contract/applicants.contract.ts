import { describe, expect, it } from "vitest";
import { ApiConflictError, ApiForbiddenError, ApiNotFoundError, ApiValidationError } from "@bc/api-client";
import { API_MESSAGES } from "@bc/contracts";
import { formFingerprint } from "@bc/core";
import { details, SCOPED_STAFF } from "./fixtures.js";
import type { MakeWorld } from "./world.js";

// Spec 0003 AC 7–10 (and spec 0002's save rules), for any backend.
export function applicantsContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: applicants`, () => {
    it("creates an applicant in Preparing, normalised, version 1, recording who added it", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail, "owner", "Ilyas Kukshiwala");
      const created = await api.createApplicant(details());
      expect(created).toMatchObject({ stage: "preparing", version: 1, createdBy: { name: "Ilyas Kukshiwala" }, updatedBy: { name: "Ilyas Kukshiwala" } });
      expect(created.details.newName).toEqual({ first: "ANITA", middle: "SURESH", last: "PATIL" });
      expect(created.checklist).toEqual({ detailsMissing: 0, formGenerated: false, locationNeeded: true, documents: { linked: false, checked: 0, total: 0 } });
      const listed = await api.listApplicants();
      expect(listed.map((a) => a.id)).toContain(created.id);
      expect(listed.find((a) => a.id === created.id)).not.toHaveProperty("details");
    });

    it("saves incomplete details and counts what's missing", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail);
      const created = await api.createApplicant(details({ source: "handwritten_form", reason: "", pincode: "" }));
      expect(created.checklist).toEqual({ detailsMissing: 2, locationNeeded: true, documents: { linked: false, checked: 0, total: 0 } });
    });

    it("refuses invalid details with a message per field", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail);
      const attempt = api.createApplicant(details({ oldName: { first: "R.K.", last: "X" }, pincode: "12" }));
      await expect(attempt).rejects.toBeInstanceOf(ApiValidationError);
      await expect(attempt).rejects.toMatchObject({ errors: { "oldName.first": "Use letters and spaces only.", pincode: expect.stringContaining("pincode") } });
    });

    it("returns the full applicant, and 'not found' for unknown ones", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail);
      const created = await api.createApplicant(details());
      expect((await api.getApplicant(created.id)).details.address).toBe("12 SHANTI NAGAR, THANE");
      await expect(api.getApplicant("000000000000000000000000")).rejects.toBeInstanceOf(ApiNotFoundError);
    });

    it("bumps the version on every save and records who changed it", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail, "owner", "Ilyas Kukshiwala");
      const staff = await world.as("huzaifa@example.com", "staff", "Huzaifa");
      const created = await owner.createApplicant(details());
      const edited = await staff.updateApplicant(created.id, { ...created.details, address: "NEW ADDRESS, THANE" }, created.version);
      expect(edited).toMatchObject({ version: 2, createdBy: { name: "Ilyas Kukshiwala" }, updatedBy: { name: "Huzaifa" } });
      expect(edited.details.address).toBe("NEW ADDRESS, THANE");
    });

    it("refuses a save over a newer version, and accepts the latest", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      const staff = await world.as("huzaifa@example.com", "staff");
      const created = await owner.createApplicant(details());
      await staff.updateApplicant(created.id, { ...created.details, address: "STAFF ADDRESS" }, 1);
      const stale = owner.updateApplicant(created.id, { ...created.details, address: "OWNER ADDRESS" }, 1);
      await expect(stale).rejects.toBeInstanceOf(ApiConflictError);
      await expect(stale).rejects.toThrow(API_MESSAGES.conflict);
      const latest = await owner.getApplicant(created.id);
      await expect(owner.updateApplicant(created.id, { ...latest.details, address: "OWNER ADDRESS" }, latest.version)).resolves.toMatchObject({ version: 3 });
    });

    it("records that the form was generated, with what was printed", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail);
      const created = await api.createApplicant(details());
      const marked = await api.markFormGenerated(created.id, formFingerprint(created.details));
      expect(marked).toMatchObject({ version: 2, formFingerprint: formFingerprint(created.details), checklist: { formGenerated: true } });
    });

    it("has no batches until submitting exists", async () => {
      const world = await makeWorld();
      expect(await (await world.as(world.ownerEmail)).listBatches()).toEqual([]);
    });
  });

  describe(`${name}: applicants, by role`, () => {
    it("shows a role scoped to its own applicants only those, and hides the rest as 'not found'", async () => {
      const world = await makeWorld({ roles: SCOPED_STAFF });
      const owner = await world.as(world.ownerEmail);
      const agent = await world.as("agent@example.com", "staff");
      const theirs = await agent.createApplicant(details({ newName: { first: "OWN", last: "ONE" } }));
      const others = await owner.createApplicant(details());

      expect((await agent.listApplicants()).map((a) => a.id)).toEqual([theirs.id]);
      expect((await owner.listApplicants()).map((a) => a.id).sort()).toEqual([theirs.id, others.id].sort());
      await expect(agent.getApplicant(others.id)).rejects.toBeInstanceOf(ApiNotFoundError);
      await expect(agent.updateApplicant(others.id, others.details, others.version)).rejects.toBeInstanceOf(ApiNotFoundError);
      await expect(agent.updateApplicant(theirs.id, { ...theirs.details, address: "X ROAD" }, theirs.version)).resolves.toMatchObject({ version: 2 });
    });

    it("refuses an action the role doesn't have", async () => {
      const world = await makeWorld({ roles: SCOPED_STAFF });
      const agent = await world.as("agent@example.com", "staff");
      const theirs = await agent.createApplicant(details());
      await expect(agent.markFormGenerated(theirs.id, "x")).rejects.toBeInstanceOf(ApiForbiddenError);
      await expect(agent.listPeople()).rejects.toBeInstanceOf(ApiForbiddenError);
    });
  });
}
