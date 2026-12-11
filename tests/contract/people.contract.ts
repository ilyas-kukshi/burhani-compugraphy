import { describe, expect, it } from "vitest";
import { ApiForbiddenError, ApiValidationError } from "@bc/api-client";
import { PEOPLE_MESSAGES } from "@bc/core";
import type { MakeWorld } from "./world.js";

// Spec 0003 AC 7 (people part) and 12, for any backend.
export function peopleContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: people`, () => {
    it("lets the Owner add people, normalising the email and recording who added them", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail, "owner", "Ilyas Kukshiwala");
      const added = await owner.addPerson({ email: "  Murtuza@Example.COM ", role: "staff" });
      expect(added).toMatchObject({ email: "murtuza@example.com", role: "staff", active: true, fixedOwner: false });
      expect(added.addedBy?.name).toBe("Ilyas Kukshiwala");
      expect(added.lastSignInAt).toBeUndefined();
      expect((await owner.listPeople()).map((p) => p.email)).toContain("murtuza@example.com");
    });

    it("refuses invalid and duplicate emails, on the email field", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      await owner.addPerson({ email: "murtuza@example.com", role: "staff" });
      for (const [email, message] of [
        ["not-an-email", PEOPLE_MESSAGES.invalidEmail],
        ["MURTUZA@example.com", PEOPLE_MESSAGES.alreadyAdded],
      ] as const) {
        const attempt = owner.addPerson({ email, role: "staff" });
        await expect(attempt).rejects.toBeInstanceOf(ApiValidationError);
        await expect(attempt).rejects.toMatchObject({ errors: { email: message } });
      }
    });

    it("keeps people management to the Owner", async () => {
      const world = await makeWorld();
      const staff = await world.as("huzaifa@example.com", "staff");
      await expect(staff.listPeople()).rejects.toBeInstanceOf(ApiForbiddenError);
      await expect(staff.addPerson({ email: "x@example.com", role: "staff" })).rejects.toBeInstanceOf(ApiForbiddenError);
    });

    it("protects the OWNER_EMAIL account and stops anyone changing themselves", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      const second = await world.as("second.owner@example.com", "owner");
      const fixedId = (await owner.getSession()).person.id;
      const secondId = (await second.getSession()).person.id;
      await expect(second.updatePerson(fixedId, { active: false })).rejects.toThrow(PEOPLE_MESSAGES.fixedOwner);
      await expect(second.updatePerson(secondId, { role: "staff" })).rejects.toThrow(PEOPLE_MESSAGES.self);
      await expect(owner.updatePerson(secondId, { role: "staff" })).resolves.toMatchObject({ role: "staff" });
    });

    it("turns people off and on, never deleting them", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      const added = await owner.addPerson({ email: "murtuza@example.com", role: "staff" });
      expect(await owner.updatePerson(added.id, { active: false })).toMatchObject({ active: false });
      expect((await owner.listPeople()).find((p) => p.id === added.id)?.active).toBe(false);
      expect(await owner.updatePerson(added.id, { active: true })).toMatchObject({ active: true });
    });
  });
}
