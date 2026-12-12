import type { PersonRef } from "../../access.js";

/**
 * Submitting to the portal (spec 0005): batches, what the server keeps about each portal application,
 * the events the desktop app reports while it runs, and the Portal account settings.
 */

/** The portal's service id for "Gazzette Part 2 for Change in Name". */
export const GAZETTE_NAME_CHANGE_SERVICE_ID = "2239";

/** The application on the portal, saved the moment its ID is known. Enough to reopen it later. */
export interface PortalApplication {
  /** Digits only. */
  applicationId: string;
  /** The portal's district id the application was made under (needed to reopen it). */
  districtId: string;
  serviceId: string;
  /** ISO 8601: when the ID was saved. */
  createdAt: string;
  createdBy: PersonRef;
  /** ISO 8601: when it reached the payment summary (stage Submitted). */
  submittedAt?: string;
  submittedBy?: PersonRef;
  /** True when an operator typed the ID in after checking the portal. */
  enteredByHand?: boolean;
}

/** A submission in progress for one applicant. Cleared once it reaches Submitted or is stopped. */
export interface SubmissionProgress {
  batchId: string;
  /** ISO 8601. */
  startedAt: string;
  startedBy: PersonRef;
  /**
   * ISO 8601: set just before the click that creates the application on the portal. With no
   * application ID saved, it means "may have been created": never retried without asking.
   */
  creatingAt?: string;
}

/** What the desktop app reports while submitting. */
export type SubmissionEvent =
  /** Starting (or retrying) this applicant in a batch. */
  | { type: "started"; batchId: string }
  /** About to click the button that creates the application. */
  | { type: "creating" }
  /** The application ID was read from the portal (or typed in by hand after checking the portal). */
  | { type: "created"; applicationId: string; districtId: string; byHand?: boolean }
  /** Reached the payment summary with the same ID; an update that moved district says so (spec 0010). */
  | { type: "submitted"; districtId?: string }
  /** Something went wrong; the applicant goes to Needs fix. */
  | { type: "failed"; reason: string; action: SubmissionFixAction }
  /** Stopped before anything was created; back to Ready to submit, out of the batch. */
  | { type: "stopped" }
  /** After checking the portal: it was not created, so it may be submitted again. */
  | { type: "not_created" }
  /** A saved district, taluka or village is no longer on the portal's lists. */
  | { type: "location_missing"; reason: string };

export const SUBMISSION_FIX_ACTIONS = ["retry_automation", "choose_village", "edit_details", "check_portal", "review"] as const;
export type SubmissionFixAction = (typeof SUBMISSION_FIX_ACTIONS)[number];

export interface CreateBatchRequest {
  applicantIds: string[];
}

/** As the portal lists them (seen 12 Dec 2026): Mr., Mrs, Ms, Shri, Shrimati, Kumar, Kumari. */
export const SALUTATIONS = ["MR", "MRS", "MS", "SHRI", "SHRIMATI", "KUMAR", "KUMARI"] as const;
export type Salutation = (typeof SALUTATIONS)[number];

export const PORTAL_GENDERS = ["M", "F", "T"] as const;
export type PortalGender = (typeof PORTAL_GENDERS)[number];

/**
 * The account holder's details, used on every application (spec 0002: the portal's applicant is always
 * the account holder). Name and mobile come from the portal login itself. Edited by an Owner.
 */
export interface PortalAccount {
  /** The Aaple Sarkar username: needed to reopen a saved application. Never the password. */
  username: string;
  salutation: Salutation;
  /** dd/mm/yyyy, as the portal takes it. */
  dateOfBirth: string;
  gender: PortalGender;
  email: string;
  updatedAt?: string;
  updatedBy?: PersonRef;
}

export type PortalAccountInput = Omit<PortalAccount, "updatedAt" | "updatedBy">;
