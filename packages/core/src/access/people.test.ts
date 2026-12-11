import { describe, expect, it } from "vitest";
import type { Person } from "@bc/contracts";
import { addPersonProblem, normalizeEmail, personChangeProblem, PEOPLE_MESSAGES } from "./people.js";

const make = (id: string, over: Partial<Person> = {}): Person => ({
  id,
  email: `${id}@gmail.com`,
  role: "staff",
  active: true,
  fixedOwner: false,
  addedAt: "2026-12-11T10:00:00Z",
  ...over,
});

const owner = make("owner", { role: "owner", fixedOwner: true });
const ilyas = make("ilyas", { role: "owner" });
const huzaifa = make("huzaifa");
const everyone = [owner, ilyas, huzaifa];

// AC 12 (rules)
describe("adding a person", () => {
  it("normalises the email", () => {
    expect(normalizeEmail("  Huzaifa@Gmail.COM ")).toBe("huzaifa@gmail.com");
  });

  it("refuses an invalid email", () => {
    expect(addPersonProblem("not-an-email", everyone)).toBe(PEOPLE_MESSAGES.invalidEmail);
    expect(addPersonProblem("", everyone)).toBe(PEOPLE_MESSAGES.invalidEmail);
  });

  it("refuses an email that's already added, whatever its case", () => {
    expect(addPersonProblem("HUZAIFA@gmail.com", everyone)).toBe(PEOPLE_MESSAGES.alreadyAdded);
  });

  it("accepts a new email", () => {
    expect(addPersonProblem("murtuza@gmail.com", everyone)).toBeUndefined();
  });
});

describe("changing a person", () => {
  it("never changes the OWNER_EMAIL account", () => {
    expect(personChangeProblem(ilyas, owner, { active: false }, everyone)).toBe(PEOPLE_MESSAGES.fixedOwner);
    expect(personChangeProblem(ilyas, owner, { role: "staff" }, everyone)).toBe(PEOPLE_MESSAGES.fixedOwner);
  });

  it("doesn't let anyone change themselves", () => {
    expect(personChangeProblem(ilyas, ilyas, { role: "staff" }, everyone)).toBe(PEOPLE_MESSAGES.self);
    expect(personChangeProblem(ilyas, ilyas, { active: false }, everyone)).toBe(PEOPLE_MESSAGES.self);
  });

  it("keeps at least one active Owner", () => {
    const onlyOwner = make("solo", { role: "owner" });
    const admin = make("admin", { role: "owner", active: true });
    const people = [onlyOwner, admin];
    // admin turning off solo leaves admin, so it's allowed
    expect(personChangeProblem(admin, onlyOwner, { active: false }, people)).toBeUndefined();
    // with admin turned off already, solo is the last active Owner
    const last = [onlyOwner, { ...admin, active: false }];
    expect(personChangeProblem(make("x", { role: "owner" }), onlyOwner, { role: "staff" }, last)).toBe(PEOPLE_MESSAGES.lastOwner);
  });

  it("allows an Owner to change Staff", () => {
    expect(personChangeProblem(ilyas, huzaifa, { role: "owner" }, everyone)).toBeUndefined();
    expect(personChangeProblem(ilyas, huzaifa, { active: false }, everyone)).toBeUndefined();
  });

  it("refuses anyone without people management", () => {
    expect(personChangeProblem(huzaifa, make("other"), { active: false }, everyone)).toBe(PEOPLE_MESSAGES.forbidden);
  });
});
