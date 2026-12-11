import type { Person } from "@bc/contracts";

/** Fictional people for demos (npm run dev:sample) and tests. */
export const SAMPLE_OWNER_EMAIL = "owner@example.com";

export const SAMPLE_PEOPLE: Person[] = [
  { id: "u-owner", email: SAMPLE_OWNER_EMAIL, name: "Ilyas Kukshiwala", role: "owner", active: true, fixedOwner: true, addedAt: "2026-12-01T09:00:00.000Z", lastSignInAt: "2026-12-11T09:00:00.000Z" },
  { id: "u-huzaifa", email: "huzaifa@example.com", name: "Huzaifa", role: "staff", active: true, fixedOwner: false, addedAt: "2026-12-02T09:00:00.000Z", addedBy: { id: "u-owner", name: "Ilyas Kukshiwala" }, lastSignInAt: "2026-12-09T11:30:00.000Z" },
  { id: "u-murtuza", email: "murtuza@example.com", role: "staff", active: true, fixedOwner: false, addedAt: "2026-12-10T09:00:00.000Z", addedBy: { id: "u-owner", name: "Ilyas Kukshiwala" } },
  { id: "u-former", email: "former.agent@example.com", name: "Former agent", role: "staff", active: false, fixedOwner: false, addedAt: "2026-12-03T09:00:00.000Z", addedBy: { id: "u-owner", name: "Ilyas Kukshiwala" }, lastSignInAt: "2026-12-05T10:00:00.000Z" },
];
