import { randomBytes } from "node:crypto";
import type { Applicant, Batch, DgpsCheckRun, PortalAccount } from "@bc/contracts";
import type { DesktopCode, Store, StoredPerson } from "./types.js";

const objectIdLike = () => randomBytes(12).toString("hex");
const copy = <T>(v: T): T => structuredClone(v);

/** The same behaviour as the MongoDB store, kept in memory (tests and local runs without a database). */
export function memoryStore(): Store {
  const people: StoredPerson[] = [];
  const applicants: Applicant[] = [];
  const codes = new Map<string, DesktopCode>();
  const batches: Batch[] = [];
  let portalAccount: PortalAccount | undefined;
  let dgpsCheck: DgpsCheckRun | undefined;
  let serial = 0;
  return {
    batches: {
      async list() {
        return copy(batches).reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      },
      async insert(batch) {
        const stored = { ...copy(batch), id: objectIdLike() };
        batches.push(stored);
        return copy(stored);
      },
    },
    settings: {
      async portalAccount() {
        return copy(portalAccount);
      },
      async savePortalAccount(account) {
        portalAccount = copy(account);
      },
      async lastDgpsCheck() {
        return copy(dgpsCheck);
      },
      async saveDgpsCheck(run) {
        dgpsCheck = copy(run);
      },
      async nextSerial() {
        serial += 1;
        return serial;
      },
      async raiseSerial(atLeast) {
        serial = Math.max(serial, atLeast);
      },
    },
    desktopCodes: {
      async put(code, entry) {
        codes.set(code, { ...entry });
      },
      async take(code) {
        const entry = codes.get(code);
        codes.delete(code);
        return entry;
      },
    },
    people: {
      async list() {
        return copy(people);
      },
      async byId(id) {
        return copy(people.find((p) => p.id === id));
      },
      async byEmail(email) {
        return copy(people.find((p) => p.email === email));
      },
      async insert(person) {
        if (people.some((p) => p.email === person.email)) throw new Error(`Duplicate email ${person.email}`);
        const stored = { ...copy(person), id: objectIdLike() };
        people.push(stored);
        return copy(stored);
      },
      async update(id, patch) {
        const found = people.find((p) => p.id === id);
        if (!found) return undefined;
        Object.assign(found, copy(patch));
        return copy(found);
      },
    },
    applicants: {
      newId: objectIdLike,
      async list() {
        return copy(applicants);
      },
      async byId(id) {
        return copy(applicants.find((a) => a.id === id));
      },
      async insert(applicant) {
        applicants.unshift(copy(applicant));
      },
      async replaceIfVersion(applicant, expectedVersion) {
        const i = applicants.findIndex((a) => a.id === applicant.id && a.version === expectedVersion);
        if (i < 0) return false;
        applicants[i] = copy(applicant);
        return true;
      },
      async setSerialIfMissing(id, n) {
        const a = applicants.find((x) => x.id === id);
        if (!a || a.serial !== undefined) return false;
        a.serial = n;
        return true;
      },
    },
  };
}
