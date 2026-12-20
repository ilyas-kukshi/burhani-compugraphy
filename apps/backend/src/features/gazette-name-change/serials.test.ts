import { describe, expect, it } from "vitest";
import type { Applicant } from "@bc/contracts";
import { memoryStore } from "../../store/memory.js";
import { ensureSerials } from "./serials.js";

// Spec 0014: numbering the applicants added before Sr. Nos. existed.
const applicant = (id: string, createdAt: string, serial?: number) => ({ id, createdAt, version: 1, ...(serial ? { serial } : {}) }) as unknown as Applicant;

describe("numbering older applicants", () => {
  it("numbers them oldest first, after any number in use, once, and moves the counter past them", async () => {
    const store = memoryStore();
    await store.applicants.insert(applicant("c", "2026-12-03T00:00:00.000Z"));
    await store.applicants.insert(applicant("a", "2026-12-01T00:00:00.000Z"));
    await store.applicants.insert(applicant("b", "2026-12-02T00:00:00.000Z"));
    await ensureSerials(store);
    const serials = Object.fromEntries((await store.applicants.list()).map((a) => [a.id, a.serial]));
    expect(serials).toEqual({ a: 1, b: 2, c: 3 });
    expect(await store.settings.nextSerial()).toBe(4);
    await ensureSerials(store); // again: nothing changes
    expect(Object.fromEntries((await store.applicants.list()).map((a) => [a.id, a.serial]))).toEqual(serials);
  });
  it("two servers numbering at once agree", async () => {
    const store = memoryStore();
    await store.applicants.insert(applicant("a", "2026-12-01T00:00:00.000Z"));
    await store.applicants.insert(applicant("b", "2026-12-02T00:00:00.000Z"));
    const other = { ...store, applicants: { ...store.applicants } }; // a second server's view of the same data
    await Promise.all([ensureSerials(store), ensureSerials(other)]);
    expect((await store.applicants.list()).map((a) => [a.id, a.serial]).sort()).toEqual([["a", 1], ["b", 2]]);
  });
});
