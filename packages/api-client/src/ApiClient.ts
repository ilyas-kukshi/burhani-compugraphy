import type { ApplicantSummary, Batch } from "@bc/contracts";

/**
 * Everything the clients (website, desktop) ask of the backend.
 * Implemented by the HTTP client (later) and by MockApiClient.
 */
export interface ApiClient {
  /** All gazette change-of-name applicants. */
  listApplicants(): Promise<ApplicantSummary[]>;
  /** Batches, newest first. */
  listBatches(): Promise<Batch[]>;
  /** Submitted → Approved. Rejects if the applicant isn't submitted. */
  approve(applicantId: string): Promise<ApplicantSummary>;
  /** Approved → Submitted. Rejects if the applicant isn't approved. */
  unapprove(applicantId: string): Promise<ApplicantSummary>;
}

/** The server could not be reached or returned an error. */
export class ApiUnavailableError extends Error {
  constructor(message = "Can't reach the server.") {
    super(message);
    this.name = "ApiUnavailableError";
  }
}
