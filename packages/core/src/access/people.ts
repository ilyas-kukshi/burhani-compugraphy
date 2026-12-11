import { API_MESSAGES, type Person, type UpdatePersonRequest } from "@bc/contracts";
import { can } from "./permissions.js";

/** People page rules (spec 0003). Pure: the backend enforces them, the page shows them as disabled controls. */
export const PEOPLE_MESSAGES = {
  invalidEmail: "Enter a valid email address.",
  alreadyAdded: "This email has already been added.",
  fixedOwner: "Set in Vercel: this account is always the Owner.",
  self: "You can't change your own role or turn yourself off.",
  lastOwner: "There must always be at least one active Owner.",
  forbidden: API_MESSAGES.forbidden,
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Why this email can't be added, or undefined if it can. */
export function addPersonProblem(email: string, people: Person[]): string | undefined {
  const e = normalizeEmail(email);
  if (!EMAIL.test(e)) return PEOPLE_MESSAGES.invalidEmail;
  if (people.some((p) => p.email === e)) return PEOPLE_MESSAGES.alreadyAdded;
  return undefined;
}

/** Why `actor` can't make this change to `target`, or undefined if they can. */
export function personChangeProblem(actor: Person, target: Person, change: UpdatePersonRequest, people: Person[]): string | undefined {
  if (!can(actor, "users.manage")) return PEOPLE_MESSAGES.forbidden;
  if (target.fixedOwner) return PEOPLE_MESSAGES.fixedOwner;
  if (actor.id === target.id) return PEOPLE_MESSAGES.self;
  const losesOwner = target.role === "owner" && target.active && ((change.role !== undefined && change.role !== "owner") || change.active === false);
  if (losesOwner) {
    const otherActiveOwners = people.filter((p) => p.id !== target.id && p.role === "owner" && p.active);
    if (otherActiveOwners.length === 0) return PEOPLE_MESSAGES.lastOwner;
  }
  return undefined;
}
