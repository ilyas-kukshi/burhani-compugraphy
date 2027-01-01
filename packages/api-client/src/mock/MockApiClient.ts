import {
  API_MESSAGES,
  type AddPersonRequest,
  type Applicant,
  type ApplicantDetails,
  type ApplicantSummary,
  type Batch,
  type ConfirmWarningRequest,
  type DgpsCheckRun,
  type DocumentReport,
  type MarkSignatureRequest,
  type PermissionName,
  type Person,
  type PersonRef,
  type PortalAccount,
  type PortalAccountInput,
  type SubmissionEvent,
  type RecordPaymentRequest,
  type PublicConfig,
  type RoleId,
  type Session,
  type UpdatePersonRequest,
} from "@bc/contracts";
import {
  ROLES,
  DGPS_SYSTEM,
  dgpsAnswerProblem,
  dgpsReportedRecord,
  dgpsRunProblem,
  approvalPageRecord,
  approvalPagesProblem,
  gazettePagesProblem,
  gazettePagesRecord,
  ARCHIVED_MESSAGE,
  archiveProblem,
  archivedRefuses,
  archivedRecord,
  restoredRecord,
  addPersonProblem,
  base64url,
  can,
  confirmationProblem,
  documentsReportedRecord,
  isPkceValue,
  pkceChallenge,
  reportProblem,
  signatureMarkProblem,
  signatureMarkedRecord,
  warningConfirmedRecord,
  applySubmissionEvent,
  paidRecord,
  paymentProblem,
  batchNameFor,
  indiaDayMonth,
  portalAccountProblems,
  submissionEventProblem,
  changeCancelledRecord,
  changeRequestedRecord,
  filedAgainRecord,
  editedApplicantRecord,
  formGeneratedRecord,
  newApplicantRecord,
  normalizeEmail,
  personChangeProblem,
  summaryOf,
  type RecordResult,
  type RoleDefinition,
} from "@bc/core";
import type { DgpsAnswer } from "../ApiClient.js";
import {
  ApiConflictError,
  ApiForbiddenError,
  ApiNoAccessError,
  ApiNotFoundError,
  ApiSignInRequired,
  ApiUnavailableError,
  ApiValidationError,
  type ApiClient,
} from "../ApiClient.js";
import { SAMPLE_APPLICANTS, SAMPLE_BATCHES } from "./sampleData.js";
import { sampleApplicant } from "./sampleDetails.js";
import { SAMPLE_OWNER_EMAIL, SAMPLE_PEOPLE } from "./samplePeople.js";

/** Deep copy for plain JSON data (platform-neutral: no DOM or Node typings needed). */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** setTimeout exists in browsers and Node; typed here so this package needs neither's type definitions. */
const wait = (ms: number) =>
  new Promise<void>((resolve) =>
    (globalThis as unknown as { setTimeout: (cb: () => void, ms: number) => unknown }).setTimeout(resolve, ms),
  );

const refOf = (p: Person): PersonRef => ({ id: p.id, name: p.name ?? p.email });

export interface MockBackendOptions {
  /** "default": sample applicants and people. "empty": nobody and nothing (the Owner is added at first sign-in). */
  data?: "default" | "empty";
  /** The account that is always Owner (OWNER_EMAIL on the real backend). */
  ownerEmail?: string;
  /** Replaces the roles, e.g. to test a role scoped to its own applicants. */
  roles?: Record<RoleId, RoleDefinition>;
  now?: () => string;
}

/**
 * The shared in-memory data behind one or more MockApiClients (one per signed-in person), applying the
 * same rules as the real backend, from @bc/core. Used by the website's sample mode and by the shared tests.
 */
export class MockBackend {
  readonly people: Person[];
  readonly applicants: Applicant[];
  readonly batches: Batch[];
  readonly ownerEmail: string;
  readonly roles: Record<RoleId, RoleDefinition>;
  readonly now: () => string;
  private nextId = 1;
  /** Desktop sign-in codes: code → who, the PKCE challenge, and when it expires (ms). */
  /** Settings → Portal account (spec 0005). */
  portalAccount: PortalAccount | undefined;
  /** The last DGPS check (spec 0012). */
  lastDgpsCheck: DgpsCheckRun | undefined;

  readonly desktopCodes = new Map<string, { personId: string; challenge: string; expires: number }>();

  constructor(options: MockBackendOptions = {}) {
    const empty = options.data === "empty";
    this.ownerEmail = normalizeEmail(options.ownerEmail ?? SAMPLE_OWNER_EMAIL);
    this.roles = options.roles ?? ROLES;
    this.now = options.now ?? (() => new Date().toISOString());

    this.people = empty ? [] : clone(SAMPLE_PEOPLE);
    this.applicants = empty ? [] : clone(SAMPLE_APPLICANTS).map(sampleApplicant);
    // Spec 0014: Sr. Nos. in the order the sample applicants were added.
    [...this.applicants]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .forEach((a, i) => {
        a.serial ??= i + 1;
      });
    this.batches = empty ? [] : clone(SAMPLE_BATCHES);
    this.portalAccount = empty ? undefined : { username: "burhani", salutation: "MR", dateOfBirth: "01/01/1970", gender: "M", email: "owner@example.com" };
  }

  id(prefix: string) {
    return `${prefix}-${this.nextId++}`;
  }

  /** Adds (or updates the role of) a person directly, for tests. */
  ensurePerson(email: string, role: RoleId, name?: string): Person {
    const e = normalizeEmail(email);
    const existing = this.people.find((p) => p.email === e);
    if (existing) {
      existing.role = role;
      existing.active = true;
      return existing;
    }
    const person: Person = { id: this.id("u"), email: e, role, active: true, fixedOwner: e === this.ownerEmail, addedAt: this.now(), ...(name ? { name } : {}) };
    this.people.push(person);
    return person;
  }
}

export interface MockApiClientOptions extends MockBackendOptions {
  /** Shares data with other clients (several people signed in at once). */
  backend?: MockBackend;
  /** The email signed in at start; null starts signed out. Default: the sample Owner. */
  signedInAs?: string | null;
  /** "unreachable": every call fails. */
  scenario?: "default" | "empty" | "unreachable";
  /** Simulated network delay per call, to show loading states. */
  delayMs?: number;
}

/**
 * Stand-in for the backend, for the website's sample mode and for tests. Sign-in is faked: the
 * "Google credential" is the email itself. Returns copies so callers can't change its data.
 */
export class MockApiClient implements ApiClient {
  readonly backend: MockBackend;
  private personId: string | undefined;

  constructor(private readonly options: MockApiClientOptions = {}) {
    this.backend = options.backend ?? new MockBackend({ ...options, data: options.scenario === "empty" ? "empty" : (options.data ?? "default") });
    const email = options.signedInAs === undefined ? this.backend.ownerEmail : options.signedInAs;
    if (email) {
      const found = this.backend.people.find((p) => p.email === normalizeEmail(email));
      // Starting signed in as the Owner on empty data: they'd be created at their first sign-in anyway.
      this.personId = (found ?? (normalizeEmail(email) === this.backend.ownerEmail ? this.backend.ensurePerson(email, "owner", "Owner") : undefined))?.id;
    }
  }

  async getPublicConfig(): Promise<PublicConfig> {
    await this.respond();
    return { googleClientId: "sample-mode" };
  }

  async getSession(): Promise<Session> {
    await this.respond();
    return this.sessionOf(this.me());
  }

  async signInWithGoogle(credential: string): Promise<Session> {
    await this.respond();
    const [rawEmail = "", name] = credential.split("|");
    const email = normalizeEmail(rawEmail);
    let person = this.backend.people.find((p) => p.email === email);
    if (!person && email === this.backend.ownerEmail) person = this.backend.ensurePerson(email, "owner");
    if (person && email === this.backend.ownerEmail) Object.assign(person, { role: "owner", active: true, fixedOwner: true });
    if (!person || !person.active) throw new ApiNoAccessError(API_MESSAGES.noAccess(email));
    if (name) person.name = name;
    person.lastSignInAt = this.backend.now();
    this.personId = person.id;
    return this.sessionOf(person);
  }

  async signOut(): Promise<void> {
    await this.respond();
    this.personId = undefined;
  }

  async createDesktopCode(challenge: string): Promise<string> {
    await this.respond();
    const me = this.me();
    if (!isPkceValue(challenge)) throw new ApiValidationError({ challenge: "Must be a PKCE challenge." });
    const code = base64url((globalThis as unknown as { crypto: { getRandomValues<T extends Uint8Array>(a: T): T } }).crypto.getRandomValues(new Uint8Array(24)));
    this.backend.desktopCodes.set(code, { personId: me.id, challenge, expires: Date.now() + 2 * 60 * 1000 });
    return code;
  }

  async exchangeDesktopCode(code: string, verifier: string): Promise<Session> {
    await this.respond();
    const entry = this.backend.desktopCodes.get(code);
    this.backend.desktopCodes.delete(code); // one use only
    if (!entry || entry.expires < Date.now() || !isPkceValue(verifier) || (await pkceChallenge(verifier)) !== entry.challenge) {
      throw new ApiSignInRequired("That sign-in link has expired or was already used. Sign in again from the app.");
    }
    this.personId = entry.personId;
    return this.sessionOf(this.me());
  }

  async listPeople(): Promise<Person[]> {
    await this.respond();
    this.allowed("users.manage");
    return clone(this.backend.people);
  }

  async addPerson({ email, role }: AddPersonRequest): Promise<Person> {
    await this.respond();
    const me = this.allowed("users.manage");
    const problem = addPersonProblem(email, this.backend.people);
    if (problem) throw new ApiValidationError({ email: problem }, problem);
    const person: Person = { id: this.backend.id("u"), email: normalizeEmail(email), role, active: true, fixedOwner: normalizeEmail(email) === this.backend.ownerEmail, addedAt: this.backend.now(), addedBy: refOf(me) };
    this.backend.people.push(person);
    return clone(person);
  }

  async updatePerson(id: string, change: UpdatePersonRequest): Promise<Person> {
    await this.respond();
    const me = this.allowed("users.manage");
    const target = this.backend.people.find((p) => p.id === id);
    if (!target) throw new ApiNotFoundError();
    const problem = personChangeProblem(me, target, change, this.backend.people);
    if (problem) throw new ApiForbiddenError(problem);
    Object.assign(target, change.role !== undefined ? { role: change.role } : {}, change.active !== undefined ? { active: change.active } : {});
    return clone(target);
  }

  async listApplicants(options?: { archived?: boolean }): Promise<ApplicantSummary[]> {
    await this.respond();
    const me = this.allowed("applicants.view");
    const archivedOnly = Boolean(options?.archived);
    if (archivedOnly) this.allowed("applicants.restore");
    return clone(this.backend.applicants.filter((a) => Boolean(a.archived) === archivedOnly && can(me, "applicants.view", a, this.backend.roles)).map(summaryOf));
  }

  async listBatches(): Promise<Batch[]> {
    await this.respond();
    this.allowed("applicants.view");
    return clone(this.backend.batches).reverse().sort((a: Batch, b: Batch) => b.createdAt.localeCompare(a.createdAt));
  }

  async getApplicant(id: string): Promise<Applicant> {
    await this.respond();
    return clone(this.applicantFor(id, "applicants.view"));
  }

  async createApplicant(input: ApplicantDetails): Promise<Applicant> {
    await this.respond();
    const me = this.allowed("applicants.create");
    const created = this.saved(newApplicantRecord(this.backend.id("ap-new"), input, { by: refOf(me), now: this.backend.now() }));
    const applicant: Applicant = { ...created, serial: Math.max(0, ...this.backend.applicants.map((a) => a.serial ?? 0)) + 1 };
    this.backend.applicants.unshift(applicant);
    return clone(applicant);
  }

  async updateApplicant(id: string, input: ApplicantDetails, version: number): Promise<Applicant> {
    await this.respond();
    const current = this.applicantFor(id, "applicants.edit");
    if (current.version !== version) throw new ApiConflictError();
    const updated = this.saved(editedApplicantRecord(current, input, { by: refOf(this.me()), now: this.backend.now() }));
    this.replace(updated);
    return clone(updated);
  }

  async markFormGenerated(id: string, fingerprint: string): Promise<Applicant> {
    await this.respond();
    const current = this.applicantFor(id, "applicants.generateForm");
    const updated = formGeneratedRecord(current, fingerprint, { by: refOf(this.me()), now: this.backend.now() });
    this.replace(updated);
    return clone(updated);
  }

  async reportDocuments(id: string, report: DocumentReport): Promise<Applicant> {
    await this.respond();
    const problem = reportProblem(report);
    if (problem) throw new ApiValidationError({ report: problem }, problem);
    const current = this.applicantFor(id, "applicants.edit");
    const updated = documentsReportedRecord(current, report, { now: this.backend.now() });
    this.replace(updated);
    return clone(updated);
  }

  async confirmWarning(id: string, confirmation: ConfirmWarningRequest): Promise<Applicant> {
    await this.respond();
    const problem = confirmationProblem(confirmation);
    if (problem) throw new ApiValidationError({ confirmation: problem }, problem);
    const current = this.applicantFor(id, "applicants.edit");
    const updated = warningConfirmedRecord(current, confirmation, { by: refOf(this.me()), now: this.backend.now() });
    this.replace(updated);
    return clone(updated);
  }

  async markSignature(id: string, mark: MarkSignatureRequest): Promise<Applicant> {
    await this.respond();
    const problem = signatureMarkProblem(mark);
    if (problem) throw new ApiValidationError({ mark: problem }, problem);
    const current = this.applicantFor(id, "applicants.edit");
    const updated = signatureMarkedRecord(current, mark, { by: refOf(this.me()), now: this.backend.now() });
    this.replace(updated);
    return clone(updated);
  }

  async createBatch(applicantIds: string[]): Promise<Batch> {
    await this.respond();
    const me = this.allowed("applicants.submit");
    if (!Array.isArray(applicantIds) || applicantIds.length === 0) throw new ApiValidationError({ applicantIds: "Choose the applicants to submit." });
    for (const id of applicantIds) this.applicantFor(id, "applicants.submit");
    const createdAt = this.backend.now();
    const { day, monthIndex } = indiaDayMonth(createdAt);
    const batch: Batch = { id: this.backend.id("b"), name: batchNameFor(day, monthIndex, this.backend.batches.map((b) => b.name)), createdAt, createdBy: refOf(me) };
    this.backend.batches.push(batch);
    return clone(batch);
  }

  async reportSubmission(id: string, event: SubmissionEvent): Promise<Applicant> {
    await this.respond();
    const problem = submissionEventProblem(event);
    if (problem) throw new ApiValidationError({ event: problem }, problem);
    const current = this.applicantFor(id, "applicants.submit");
    const result = applySubmissionEvent(current, event, { by: refOf(this.me()), now: this.backend.now() });
    if (!result.ok) throw result.code === "conflict" ? new ApiConflictError(result.message) : new ApiValidationError({ event: result.message }, result.message);
    this.replace(result.applicant);
    return clone(result.applicant);
  }

  async changeApplication(id: string): Promise<Applicant> {
    return this.changeWith(id, changeRequestedRecord);
  }

  async cancelChange(id: string): Promise<Applicant> {
    return this.changeWith(id, changeCancelledRecord);
  }

  async fileAgain(id: string): Promise<Applicant> {
    return this.changeWith(id, filedAgainRecord);
  }

  private async changeWith(id: string, record: typeof changeRequestedRecord): Promise<Applicant> {
    await this.respond();
    const current = this.applicantFor(id, "applicants.submit");
    const result = record(current, { by: refOf(this.me()), now: this.backend.now() });
    if (!result.ok) throw new ApiValidationError({}, result.message);
    this.replace(result.applicant);
    return clone(result.applicant);
  }

  async archiveApplicant(id: string, reason?: string): Promise<Applicant> {
    await this.respond();
    const input = reason ? { reason } : {};
    const problem = archiveProblem(input);
    if (problem) throw new ApiValidationError({ reason: problem }, problem);
    const current = this.applicantFor(id, "applicants.archive");
    const result = archivedRecord(current, input, { by: refOf(this.me()), now: this.backend.now() });
    if (!result.ok) throw new ApiValidationError({}, result.message);
    this.replace(result.applicant);
    return clone(result.applicant);
  }

  async restoreApplicant(id: string): Promise<Applicant> {
    await this.respond();
    const current = this.applicantFor(id, "applicants.restore");
    const result = restoredRecord(current, { by: refOf(this.me()), now: this.backend.now() });
    if (!result.ok) throw new ApiValidationError({}, result.message);
    this.replace(result.applicant);
    return clone(result.applicant);
  }

  async reportDgpsAnswer(id: string, answer: DgpsAnswer): Promise<Applicant> {
    await this.respond();
    const problem = dgpsAnswerProblem(answer);
    if (problem) throw new ApiValidationError({ answer: problem }, problem);
    const current = this.applicantFor(id, "applicants.pay");
    const result = dgpsReportedRecord(current, answer, { by: DGPS_SYSTEM, now: this.backend.now() });
    if (!result.ok) throw new ApiValidationError({}, result.message);
    if (result.applicant !== current) this.replace(result.applicant);
    return clone(result.applicant);
  }

  async markGazettePages(ids: string[], made: boolean): Promise<void> {
    await this.respond();
    const problem = gazettePagesProblem({ ids, made });
    if (problem) throw new ApiValidationError({ gazettePages: problem }, problem);
    for (const id of new Set(ids)) {
      const current = this.applicantFor(id, "applicants.view");
      const result = gazettePagesRecord(current, made, { by: refOf(this.me()), now: this.backend.now() });
      if (!result.ok) throw new ApiValidationError({}, result.message);
      if (result.applicant !== current) this.replace(result.applicant);
    }
  }

  async markApprovalPages(ids: string[], printed: boolean): Promise<void> {
    await this.respond();
    const problem = approvalPagesProblem({ ids, printed });
    if (problem) throw new ApiValidationError({ approvalPages: problem }, problem);
    for (const id of new Set(ids)) {
      const current = this.applicantFor(id, "applicants.view");
      const result = approvalPageRecord(current, printed, { by: refOf(this.me()), now: this.backend.now() });
      if (!result.ok) throw new ApiValidationError({}, result.message);
      if (result.applicant !== current) this.replace(result.applicant);
    }
  }

  async saveDgpsCheck(run: DgpsCheckRun): Promise<DgpsCheckRun> {
    await this.respond();
    this.allowed("applicants.pay");
    const problem = dgpsRunProblem(run);
    if (problem) throw new ApiValidationError({ run: problem }, problem);
    this.backend.lastDgpsCheck = clone(run);
    return clone(run);
  }

  async lastDgpsCheck(): Promise<DgpsCheckRun | null> {
    await this.respond();
    this.allowed("applicants.view");
    return clone(this.backend.lastDgpsCheck ?? null);
  }

  async recordPayment(id: string, payment: RecordPaymentRequest): Promise<Applicant> {
    await this.respond();
    const problem = paymentProblem(payment);
    if (problem) throw new ApiValidationError({ payment: problem }, problem);
    const current = this.applicantFor(id, "applicants.pay");
    const result = paidRecord(current, payment, { by: refOf(this.me()), now: this.backend.now() });
    if (!result.ok) throw new ApiValidationError({ payment: result.message }, result.message);
    this.replace(result.applicant);
    return clone(result.applicant);
  }

  async getPortalAccount(): Promise<PortalAccount | undefined> {
    await this.respond();
    this.me();
    return this.backend.portalAccount ? clone(this.backend.portalAccount) : undefined;
  }

  async savePortalAccount(input: PortalAccountInput): Promise<PortalAccount> {
    await this.respond();
    const me = this.allowed("settings.manage");
    const clean: PortalAccountInput = { ...input, username: input.username.trim(), email: input.email.trim().toLowerCase(), dateOfBirth: input.dateOfBirth.trim() };
    const problems = portalAccountProblems(clean, new Date(this.backend.now()));
    if (Object.keys(problems).length) throw new ApiValidationError(problems);
    this.backend.portalAccount = { ...clean, updatedAt: this.backend.now(), updatedBy: refOf(me) };
    return clone(this.backend.portalAccount);
  }

  private me(): Person {
    const person = this.backend.people.find((p) => p.id === this.personId);
    if (!person || !person.active) throw new ApiSignInRequired();
    return person;
  }

  private sessionOf(person: Person): Session {
    return clone({ person, permissions: this.backend.roles[person.role].permissions });
  }

  private allowed(action: PermissionName): Person {
    const me = this.me();
    if (!can(me, action, undefined, this.backend.roles)) throw new ApiForbiddenError();
    return me;
  }

  /** 403 without the permission; 404 if missing or outside the person's scope. */
  private applicantFor(id: string, action: PermissionName): Applicant {
    const me = this.allowed(action);
    const found = this.backend.applicants.find((a) => a.id === id);
    if (!found || !can(me, "applicants.view", found, this.backend.roles)) throw new ApiNotFoundError();
    if (!can(me, action, found, this.backend.roles)) throw new ApiForbiddenError();
    if (archivedRefuses(found, action)) throw new ApiValidationError({}, ARCHIVED_MESSAGE);
    return found;
  }

  private saved(result: RecordResult): Applicant {
    if (!result.ok) throw new ApiValidationError(result.errors, result.message);
    return result.applicant;
  }

  private replace(applicant: Applicant) {
    this.backend.applicants[this.backend.applicants.findIndex((a) => a.id === applicant.id)] = applicant;
  }

  private async respond(): Promise<void> {
    const { delayMs = 0, scenario } = this.options;
    if (delayMs > 0) await wait(delayMs);
    if (scenario === "unreachable") throw new ApiUnavailableError();
  }
}
