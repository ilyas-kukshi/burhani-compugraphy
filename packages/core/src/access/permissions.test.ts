import { describe, expect, it } from "vitest";
import { PERMISSION_NAMES, ROLE_IDS, type PermissionName, type Session } from "@bc/contracts";
import { ROLES, can, permissionsOf, roleLabel, sessionCan, type Actor } from "./permissions.js";

const person = (role: Actor["role"], id = "p1", active = true): Actor => ({ id, role, active });
const applicantBy = (id: string) => ({ createdBy: { id, name: "X" } });

// AC 1
describe("roles", () => {
  it("lets the Owner do everything, on every applicant", () => {
    for (const p of PERMISSION_NAMES) {
      expect(can(person("owner"), p), p).toBe(true);
      expect(can(person("owner"), p, applicantBy("someone-else")), p).toBe(true);
    }
  });

  it("lets Staff do everything on every applicant, except manage people and settings, and restore archived ones", () => {
    for (const p of PERMISSION_NAMES.filter((x) => x !== "users.manage" && x !== "settings.manage" && x !== "applicants.restore")) {
      expect(can(person("staff"), p, applicantBy("someone-else")), p).toBe(true);
    }
    expect(can(person("staff"), "users.manage")).toBe(false);
    expect(can(person("staff"), "settings.manage")).toBe(false);
    expect(can(person("staff"), "applicants.restore")).toBe(false); // spec 0011
  });

  it("lets a turned-off person do nothing", () => {
    for (const p of PERMISSION_NAMES) expect(can(person("owner", "p1", false), p)).toBe(false);
  });

  it("has a label for every role", () => {
    expect(ROLE_IDS.map(roleLabel)).toEqual(["Owner", "Staff"]);
  });
});

// AC 2: a role scoped to its own applicants (an Agent later) sees and acts on only those.
describe("scope", () => {
  const scoped = { ...ROLES, owner: { label: "Agent", permissions: { "applicants.view": "own", "applicants.edit": "own" } } } as const;

  it("allows the action in general, but on an applicant only if they added it", () => {
    const agent = person("owner", "agent-1");
    expect(can(agent, "applicants.view", undefined, scoped)).toBe(true);
    expect(can(agent, "applicants.view", applicantBy("agent-1"), scoped)).toBe(true);
    expect(can(agent, "applicants.view", applicantBy("someone-else"), scoped)).toBe(false);
    expect(can(agent, "applicants.create", undefined, scoped)).toBe(false);
  });
});

// AC 3
describe("permission names", () => {
  it("every role grants only known permissions", () => {
    for (const role of ROLE_IDS) {
      for (const p of Object.keys(permissionsOf(role))) expect(PERMISSION_NAMES).toContain(p as PermissionName);
    }
  });
});

describe("sessionCan (screens)", () => {
  const session = (permissions: Session["permissions"], active = true): Session => ({
    person: { id: "me", email: "me@example.com", role: "staff", active, fixedOwner: false, addedAt: "2026-12-11T00:00:00Z" },
    permissions,
  });

  it("follows the permissions the backend sent, with their scope", () => {
    const s = session({ "applicants.view": "own", "applicants.create": "all" });
    expect(sessionCan(s, "applicants.create")).toBe(true);
    expect(sessionCan(s, "applicants.edit")).toBe(false);
    expect(sessionCan(s, "applicants.view", applicantBy("me"))).toBe(true);
    expect(sessionCan(s, "applicants.view", applicantBy("other"))).toBe(false);
    expect(sessionCan(session({ "applicants.view": "all" }, false), "applicants.view")).toBe(false);
  });
});
