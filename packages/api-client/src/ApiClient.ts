import {
  API_MESSAGES,
  type AddPersonRequest,
  type Applicant,
  type ApplicantDetails,
  type ApplicantSummary,
  type Batch,
  type ConfirmWarningRequest,
  type DgpsCheckRun,
  type DgpsDecision,
  type DocumentReport,
  type MarkSignatureRequest,
  type Person,
  type PortalAccount,
  type PortalAccountInput,
  type SubmissionEvent,
  type RecordPaymentRequest,
  type PublicConfig,
  type Session,
  type UpdatePersonRequest,
} from "@bc/contracts";

/** DGPS's answer, without the time: the backend notes when it's recorded. */
export type DgpsAnswer = Omit<DgpsDecision, "checkedAt">;

/**
 * Everything the clients (website, desktop) ask of the backend.
 * Implemented by HttpApiClient (the real backend) and MockApiClient (sample data).
 * Both pass the same shared test suites (tests/contract).
 */
export interface ApiClient {
  /** Settings needed before anyone is signed in (the Google sign-in client ID). */
  getPublicConfig(): Promise<PublicConfig>;
  /** The signed-in person and their permissions. Throws ApiSignInRequired when signed out. */
  getSession(): Promise<Session>;
  /** Signs in with the ID token from Google's button. Throws ApiNoAccessError if the account isn't added. */
  signInWithGoogle(credential: string): Promise<Session>;
  signOut(): Promise<void>;
  /** Desktop sign-in, step 1 (on the signed-in website): a one-time code bound to the app's PKCE challenge. */
  createDesktopCode(challenge: string): Promise<string>;
  /** Desktop sign-in, step 2 (in the app): trades the code and verifier for a sign-in. */
  exchangeDesktopCode(code: string, verifier: string): Promise<Session>;

  /** Everyone added, for the People page (needs users.manage). */
  listPeople(): Promise<Person[]>;
  addPerson(request: AddPersonRequest): Promise<Person>;
  updatePerson(id: string, change: UpdatePersonRequest): Promise<Person>;

  /**
   * Gazette change-of-name applicants the signed-in person may see. Archived ones are left out;
   * `{ archived: true }` lists only them and needs applicants.restore (spec 0011).
   */
  listApplicants(options?: { archived?: boolean }): Promise<ApplicantSummary[]>;
  /** Batches, newest first. */
  listBatches(): Promise<Batch[]>;
  /** One applicant with all their details. */
  getApplicant(id: string): Promise<Applicant>;
  /** Saves a new applicant (always Preparing; details may be incomplete but not invalid). */
  createApplicant(details: ApplicantDetails): Promise<Applicant>;
  /**
   * Saves edited details; the stage follows spec 0002's edit rules. `version` is the version the edit
   * started from; if someone saved since, throws ApiConflictError.
   */
  updateApplicant(id: string, details: ApplicantDetails, version: number): Promise<Applicant>;
  /** Records that the form was generated, with a fingerprint of what was printed. */
  markFormGenerated(id: string, fingerprint: string): Promise<Applicant>;
  /** What the desktop app found in the linked folder (spec 0004). Counts and slot ids only. */
  reportDocuments(id: string, report: DocumentReport): Promise<Applicant>;
  /** The operator confirms a document warning. */
  confirmWarning(id: string, confirmation: ConfirmWarningRequest): Promise<Applicant>;
  /** The operator decides an unclear signature box. */
  markSignature(id: string, mark: MarkSignatureRequest): Promise<Applicant>;

  /** Starts a batch for these applicants (spec 0005); named by the day in India. Needs applicants.submit. */
  createBatch(applicantIds: string[]): Promise<Batch>;
  /** What the desktop app did on the portal for one applicant. Throws ApiConflictError for a second, different ID. */
  reportSubmission(id: string, event: SubmissionEvent): Promise<Applicant>;
  /** Change a submitted, unpaid application; the next Submit updates it on the portal (spec 0010). Needs applicants.submit. */
  changeApplication(id: string): Promise<Applicant>;
  /** Undo Change while nothing was edited: back to Submitted. Needs applicants.submit. */
  cancelChange(id: string): Promise<Applicant>;
  /**
   * Rejected by DGPS: file a new application from the same row (spec 0025). Throws ApiValidationError saying
   * what isn't in order. Needs applicants.submit.
   */
  fileAgain(id: string): Promise<Applicant>;
  /**
   * Spec 0012: what DGPS said about a Paid applicant, as read by the desktop app (DGPS doesn't answer
   * cloud servers). Approved → Approved; rejected → Needs fix. Needs applicants.pay.
   */
  reportDgpsAnswer(id: string, answer: DgpsAnswer): Promise<Applicant>;
  /**
   * Spec 0023: these published applicants' gazette pages were made (they move to History), or weren't after
   * all (back to Published). Needs applicants.view.
   */
  markGazettePages(ids: string[], made: boolean): Promise<void>;
  /**
   * Spec 0027: these Approved (or Published) applicants' approval pages were printed, or weren't after all.
   * Needs applicants.view.
   */
  markApprovalPages(ids: string[], printed: boolean): Promise<void>;
  /** Saves the summary of a DGPS check. Needs applicants.pay. */
  saveDgpsCheck(run: DgpsCheckRun): Promise<DgpsCheckRun>;
  /** The last DGPS check; null before the first. */
  lastDgpsCheck(): Promise<DgpsCheckRun | null>;
  /** Hide an applicant (soft delete, spec 0011). Needs applicants.archive. */
  archiveApplicant(id: string, reason?: string): Promise<Applicant>;
  /** Bring an archived applicant back, exactly as it was. Needs applicants.restore. */
  restoreApplicant(id: string): Promise<Applicant>;
  /** The portal shows the application as paid (spec 0006). Needs applicants.pay. */
  recordPayment(id: string, payment: RecordPaymentRequest): Promise<Applicant>;
  /** Settings → Portal account; undefined until an Owner fills it in. */
  getPortalAccount(): Promise<PortalAccount | undefined>;
  /** Owner only (settings.manage). Throws ApiValidationError with a message per field. */
  savePortalAccount(input: PortalAccountInput): Promise<PortalAccount>;
}

/** The details were rejected; `errors` holds a message per field. */
export class ApiValidationError extends Error {
  constructor(readonly errors: Record<string, string>, message: string = API_MESSAGES.invalid) {
    super(message);
    this.name = "ApiValidationError";
  }
}

/** The server could not be reached or returned an unexpected error. */
export class ApiUnavailableError extends Error {
  constructor(message = "Can't reach the server.") {
    super(message);
    this.name = "ApiUnavailableError";
  }
}

/** Not signed in, or the sign-in ended. */
export class ApiSignInRequired extends Error {
  constructor(message: string = API_MESSAGES.unauthenticated) {
    super(message);
    this.name = "ApiSignInRequired";
  }
}

/** Google confirmed who this is, but the account hasn't been added or is turned off. */
export class ApiNoAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiNoAccessError";
  }
}

/** Signed in, but the role doesn't allow it. */
export class ApiForbiddenError extends Error {
  constructor(message: string = API_MESSAGES.forbidden) {
    super(message);
    this.name = "ApiForbiddenError";
  }
}

/** Doesn't exist, or is outside what this person may see. */
export class ApiNotFoundError extends Error {
  constructor(message: string = API_MESSAGES.notFound) {
    super(message);
    this.name = "ApiNotFoundError";
  }
}

/** Someone else saved a newer version first. */
export class ApiConflictError extends Error {
  constructor(message: string = API_MESSAGES.conflict) {
    super(message);
    this.name = "ApiConflictError";
  }
}
