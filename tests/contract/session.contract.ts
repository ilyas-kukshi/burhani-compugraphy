import { describe, expect, it } from "vitest";
import { ApiNoAccessError, ApiSignInRequired } from "@bc/api-client";
import type { MakeWorld } from "./world.js";

// Spec 0003 AC 5, 6 (and 12's first-Owner rule), for any backend.
export function sessionContract(name: string, makeWorld: MakeWorld) {
  describe(`${name}: signing in`, () => {
    it("needs a sign-in for everything but the public settings", async () => {
      const api = await (await makeWorld()).signedOut();
      expect((await api.getPublicConfig()).googleClientId).toBeTruthy();
      await expect(api.getSession()).rejects.toBeInstanceOf(ApiSignInRequired);
      await expect(api.listApplicants()).rejects.toBeInstanceOf(ApiSignInRequired);
    });

    it("lets the OWNER_EMAIL account in as Owner on its first sign-in, with its Google name", async () => {
      const world = await makeWorld();
      const api = await world.signedOut();
      const session = await api.signInWithGoogle(`${world.ownerEmail}|Ilyas Kukshiwala`);
      expect(session.person).toMatchObject({ email: world.ownerEmail, name: "Ilyas Kukshiwala", role: "owner", active: true, fixedOwner: true });
      expect(session.person.lastSignInAt).toBeTruthy();
      expect(session.permissions["users.manage"]).toBe("all");
      expect((await api.getSession()).person.email).toBe(world.ownerEmail);
    });

    it("refuses a Google account that hasn't been added, naming it", async () => {
      const api = await (await makeWorld()).signedOut();
      const attempt = api.signInWithGoogle("stranger@gmail.com|Stranger");
      await expect(attempt).rejects.toBeInstanceOf(ApiNoAccessError);
      await expect(attempt).rejects.toThrow("This Google account (stranger@gmail.com) doesn't have access. Ask the owner to add it.");
    });

    it("lets an added person in, filling in their name", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      await owner.addPerson({ email: "Huzaifa@Example.com", role: "staff" });
      const api = await world.signedOut();
      const session = await api.signInWithGoogle("huzaifa@example.com|Huzaifa");
      expect(session.person).toMatchObject({ email: "huzaifa@example.com", name: "Huzaifa", role: "staff" });
      expect(session.permissions["users.manage"]).toBeUndefined();
      expect(session.permissions["applicants.edit"]).toBe("all");
    });

    it("ends the sign-in on Sign out", async () => {
      const world = await makeWorld();
      const api = await world.as(world.ownerEmail);
      await api.signOut();
      await expect(api.getSession()).rejects.toBeInstanceOf(ApiSignInRequired);
    });

    it("applies turning off and role changes at the person's next request", async () => {
      const world = await makeWorld();
      const owner = await world.as(world.ownerEmail);
      const staff = await world.as("huzaifa@example.com", "staff");
      const id = (await staff.getSession()).person.id;

      await owner.updatePerson(id, { role: "owner" });
      expect((await staff.getSession()).person.role).toBe("owner");
      await expect(staff.listPeople()).resolves.toBeInstanceOf(Array);

      await owner.updatePerson(id, { active: false });
      await expect(staff.listApplicants()).rejects.toBeInstanceOf(ApiSignInRequired);
      const again = await world.signedOut();
      await expect(again.signInWithGoogle("huzaifa@example.com|Huzaifa")).rejects.toBeInstanceOf(ApiNoAccessError);
    });
  });
}
