import type { Applicant, ApplicantDetails, ApplicantSummary, Batch, GazetteSettings } from "@bc/contracts";

/**
 * Everything the clients (website, desktop) ask of the backend.
 * Implemented by the HTTP client (later) and by MockApiClient.
 */
export interface ApiClient {
  /** All gazette change-of-name applicants. */
  listApplicants(): Promise<ApplicantSummary[]>;
  /** Batches, newest first. */
  listBatches(): Promise<Batch[]>;
  /** One applicant with all their details. */
  getApplicant(id: string): Promise<Applicant>;
  /** Saves a new applicant (always Preparing; details may be incomplete but not invalid). */
  createApplicant(details: ApplicantDetails): Promise<Applicant>;
  /** Saves edited details; the stage follows spec 0002's edit rules. */
  updateApplicant(id: string, details: ApplicantDetails): Promise<Applicant>;
  /** Records that the form was generated, with a fingerprint of what was printed. */
  markFormGenerated(id: string, fingerprint: string): Promise<Applicant>;
  getSettings(): Promise<GazetteSettings>;
}

/** The details were rejected; `errors` holds a message per field. */
export class ApiValidationError extends Error {
  constructor(readonly errors: Record<string, string>) {
    super("Some details aren't valid.");
    this.name = "ApiValidationError";
  }
}

/** The server could not be reached or returned an error. */
export class ApiUnavailableError extends Error {
  constructor(message = "Can't reach the server.") {
    super(message);
    this.name = "ApiUnavailableError";
  }
}
