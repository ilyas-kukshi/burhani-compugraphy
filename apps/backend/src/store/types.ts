import type { Applicant, Batch, DgpsCheckRun, Person, PortalAccount } from "@bc/contracts";

/** A stored person. `fixedOwner` isn't stored: it's worked out from OWNER_EMAIL when read. */
export type StoredPerson = Omit<Person, "fixedOwner">;

export interface PeopleStore {
  list(): Promise<StoredPerson[]>;
  byId(id: string): Promise<StoredPerson | undefined>;
  byEmail(email: string): Promise<StoredPerson | undefined>;
  insert(person: Omit<StoredPerson, "id">): Promise<StoredPerson>;
  update(id: string, patch: Partial<Omit<StoredPerson, "id" | "email">>): Promise<StoredPerson | undefined>;
}

export interface ApplicantStore {
  /** A fresh ID for a new applicant. */
  newId(): string;
  list(): Promise<Applicant[]>;
  byId(id: string): Promise<Applicant | undefined>;
  insert(applicant: Applicant): Promise<void>;
  /** Saves only if the stored version is still `expectedVersion`; false means someone saved first. */
  replaceIfVersion(applicant: Applicant, expectedVersion: number): Promise<boolean>;
  /** Spec 0014: gives an older applicant its Sr. No., only if it has none; false when it already had one. */
  setSerialIfMissing(id: string, serial: number): Promise<boolean>;
}

/** One-time desktop sign-in codes (spec 0004), kept two minutes. */
export interface DesktopCode {
  personId: string;
  challenge: string;
  /** ms since epoch. */
  expiresAt: number;
}

export interface DesktopCodeStore {
  put(code: string, entry: DesktopCode): Promise<void>;
  /** Returns and deletes the code: each works once. */
  take(code: string): Promise<DesktopCode | undefined>;
}

export interface BatchStore {
  /** Newest first. */
  list(): Promise<Batch[]>;
  insert(batch: Omit<Batch, "id">): Promise<Batch>;
}

/** Settings kept once for the whole business (spec 0005: the Portal account). */
export interface SettingsStore {
  portalAccount(): Promise<PortalAccount | undefined>;
  savePortalAccount(account: PortalAccount): Promise<void>;
  /** The last DGPS check (spec 0012). */
  lastDgpsCheck(): Promise<DgpsCheckRun | undefined>;
  saveDgpsCheck(run: DgpsCheckRun): Promise<void>;
  /** Spec 0014: the next Sr. No., atomically (never the same twice). */
  nextSerial(): Promise<number>;
  /** Spec 0014: makes sure the next Sr. No. is above `atLeast`. */
  raiseSerial(atLeast: number): Promise<void>;
}

/** Everything the backend keeps. MongoDB in production; in memory for fast tests. */
export interface Store {
  people: PeopleStore;
  applicants: ApplicantStore;
  desktopCodes: DesktopCodeStore;
  batches: BatchStore;
  settings: SettingsStore;
}
