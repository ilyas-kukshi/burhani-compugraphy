import type { PersonRef } from "../../access.js";
import type { ApplicantDocuments } from "./documents.js";
import type { PortalApplication, SubmissionProgress } from "./submission.js";
import type { PaymentRecord } from "./payment.js";

/**
 * Applicant data for the Gazette change-of-name feature, as exchanged between
 * the backend and its clients. See docs/specs/0001-dashboard.md and 0002-new-applicant.md.
 */
import type { Location } from "./locations.js";

/** The four pipeline stages, in order. */
export const PIPELINE_STAGES = ["preparing", "ready_to_submit", "submitted", "paid", "approved", "published"] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/** Every applicant is in exactly one stage: a pipeline stage or "needs_fix". */
export type Stage = PipelineStage | "needs_fix";

/** Where the applicant's details came from. */
export const SOURCES = ["generated_form", "handwritten_form", "agent_typed_form"] as const;
export type Source = (typeof SOURCES)[number];

/**
 * A name as written on the official form: Name | Father's/Husband's name | Surname.
 * Letters and spaces only; any part may contain more than one word (e.g. surname "DE SOUZA").
 * While details are incomplete, `first` may be an empty string.
 */
export interface PersonName {
  first: string;
  /** Father's or husband's name. Optional on the portal. */
  middle?: string;
  last: string;
}

/** What the operator does to unblock an applicant in "needs_fix". */
export const FIX_ACTIONS = [
  "replace_scan",
  "edit_details",
  "choose_village",
  "retry_automation",
  "relink_folder",
  "review",
  /** The portal may have created the application but no ID was read: check the portal first (spec 0005). */
  "check_portal",
] as const;
export type FixAction = (typeof FIX_ACTIONS)[number];

export interface NeedsFix {
  /** Plain-language reason shown to the operator. */
  reason: string;
  action: FixAction;
  /** The stage the applicant returns to once fixed. */
  fromStage: PipelineStage;
}

/** Progress of an applicant in "preparing" (spec 0001 rev. 4). */
export interface PreparingChecklist {
  /** Required details still missing; 0 = details complete. */
  detailsMissing: number;
  /** Only for applicants whose form is generated here; undefined for handwritten / agent forms. */
  formGenerated?: boolean;
  /** True while district, taluka and village aren't all chosen: needed before submitting (spec 0005). */
  locationNeeded?: boolean;
  documents: {
    /** A local documents folder has been linked (desktop). */
    linked: boolean;
    /** Documents that passed their checks, out of those required. */
    checked: number;
    total: number;
  };
}

/** Why a check of the folder took an applicant out of Ready to submit (spec 0021). Never a file or folder name. */
export interface MovedBack {
  reason: string;
  /** ISO 8601: when it left Ready to submit. */
  at: string;
}

export interface ApplicantSummary {
  id: string;
  oldName: PersonName;
  newName: PersonName;
  source: Source;
  stage: Stage;
  /** Present exactly when stage is "needs_fix". */
  needsFix?: NeedsFix;
  /** Present for applicants in "preparing". */
  checklist?: PreparingChecklist;
  /** Present in "ready_to_submit" once a folder was checked: what will be uploaded, and when that was checked (spec 0021). */
  documentsReady?: { count: number; checkedAt: string };
  /** A change in the folder took it out of Ready to submit, and it isn't in order again yet (spec 0021). */
  movedBack?: MovedBack;
  /** Portal application ID, once submitted. Digits only, no spaces. */
  applicationId?: string;
  /** Set once the applicant has been submitted to the portal. */
  batchId?: string;
  /** A change waits to be sent to the portal: the next Submit updates the same application (spec 0010). */
  updateOnPortal?: { edited: boolean };
  /** Archived (spec 0011): hidden from the dashboard until an Owner restores it. */
  archived?: Archived;
  /** DGPS's decision after payment, as last checked (spec 0012). */
  dgps?: DgpsDecision;
  /**
   * Serial number (spec 0014), shown as "Gazz-128": 1, 2, 3… in the order applicants were added; never reused
   * or changed. Absent only until the one-time numbering of older applicants has run.
   */
  serial?: number;
  /** Printed in the weekly gazette (spec 0013): the issue's batch number, as DGPS's status page gives it. */
  gazette?: GazetteRef;
  /** Their gazette pages were made (spec 0023): they are in the History tab. */
  gazettePages?: GazettePagesMade;
  /** DGPS's approval page was made as a PDF for the customer (spec 0027); absent = not printed. */
  approvalPage?: ApprovalPageMade;
  /** Filed again after DGPS rejected an earlier application (spec 0025). */
  filedAgain?: FiledAgain;
  /** ISO 8601 timestamp. */
  updatedAt: string;
  /** Who added it; decides "own" for roles scoped to their own applicants (spec 0003). */
  createdBy: PersonRef;
}

/** Everything entered on the New applicant page (spec 0002). Values are stored normalised (block letters). */
export interface ApplicantDetails {
  source: Source;
  oldName: PersonName;
  newName: PersonName;
  reason: string;
  address: string;
  pincode: string;
  /**
   * Optional, empty unless typed. Printed on the form only; the portal fills in and locks the
   * account's own mobile, so nothing here reaches it.
   */
  formMobile: string;
  /** Recorded only: changes nothing on the portal; used by document rules (spec 0004). */
  minor: boolean;
  /** Optional here; required before submitting (spec 0005). */
  location: Location;
}

/** Full applicant record. */
export interface Applicant extends ApplicantSummary {
  details: ApplicantDetails;
  /** Goes up by one on every save; an update must name the version it started from (spec 0003). */
  version: number;
  /** ISO 8601. */
  createdAt: string;
  updatedBy: PersonRef;
  /** Documents as reported by the desktop app, and the operator's confirmations (spec 0004). */
  documents?: ApplicantDocuments;
  /**
   * Fingerprint of the printed fields when the form was last generated, to tell whether
   * a later edit means the printed form no longer matches. Undefined if never generated.
   */
  formFingerprint?: string;
  /** The application on the portal, once its ID is known (spec 0005). */
  portal?: PortalApplication;
  /** A submission in progress (spec 0005). */
  submission?: SubmissionProgress;
  /** The payment, once the portal shows it (spec 0006). */
  payment?: PaymentRecord;
  /** A submitted application being changed; Submit updates it on the portal (spec 0010). */
  portalUpdate?: PortalUpdate;
  /** Applications DGPS rejected before this one, oldest first (spec 0025). */
  earlier?: EarlierApplication[];
  /** The details as they were filed; kept when a rejected application's details are first edited (spec 0025). */
  filedDetails?: ApplicantDetails;
  /** Fingerprint of the documents the current application was filed with (spec 0025). */
  filedDocuments?: string;
}

/** An application DGPS rejected, after which a new one was filed (spec 0025). Only a record: nothing acts on it. */
export interface EarlierApplication {
  applicationId: string;
  portal: PortalApplication;
  payment?: PaymentRecord;
  /** What DGPS said. */
  rejection: DgpsDecision;
  batchId?: string;
  /** The details as they were filed. */
  details: ApplicantDetails;
  /** ISO 8601. */
  filedAgainAt: string;
  filedAgainBy: PersonRef;
}

/** What the list shows of earlier applications (spec 0025). */
export interface FiledAgain {
  /** How many times it was filed again. */
  count: number;
  /** ISO 8601: DGPS's latest rejection. */
  rejectedAt: string;
  /** DGPS's words. */
  reason?: string;
  /** Rejected application IDs, oldest first; found by search. */
  applicationIds: string[];
}

/**
 * What DGPS's public "Check Application Status" page said (spec 0012).
 * - approved: with the registration number (e.g. "M-26516837"); the applicant moves to Approved.
 * - rejected: DGPS's message word for word; the applicant moves to Needs fix.
 * - pending: not decided yet ("in process", or no record yet); stays Paid.
 * - unreadable: an answer the app doesn't recognise; nothing moves, DGPS's message (if any) is kept.
 */
export interface DgpsDecision {
  outcome: "approved" | "rejected" | "pending" | "unreadable";
  /** ISO 8601. */
  checkedAt: string;
  registrationNumber?: string;
  message?: string;
  /** ISO 8601: when the decision (approved or rejected) was first recorded; kept by later checks (spec 0013). */
  decidedAt?: string;
  /** With an approval, once DGPS's "View Gazzets" works: the issue's batch number (spec 0013). */
  gazetteBatch?: string;
}

/** Where an applicant was published (spec 0013). The issue is fetched again from the application ID. */
export interface GazetteRef {
  /** DGPS's batch number for the weekly issue, e.g. "3389". */
  batch: string;
  /** ISO 8601: when the app first saw it published. */
  seenAt: string;
}

/** When a published applicant's gazette pages were last made, and by whom (spec 0023). */
export interface GazettePagesMade {
  /** ISO 8601. */
  at: string;
  by: PersonRef;
}

/** When an applicant's approval page was last made, and by whom (spec 0027). */
export interface ApprovalPageMade {
  /** ISO 8601. */
  at: string;
  by: PersonRef;
}

/** Marks approval pages as printed, or not printed after all, for many applicants at once (spec 0027). */
export interface MarkApprovalPagesRequest {
  ids: string[];
  printed: boolean;
}

/** Marks gazette pages as made, or not made after all, for many applicants at once (spec 0023). */
export interface MarkGazettePagesRequest {
  ids: string[];
  made: boolean;
}

/** One run of the DGPS check by the desktop app: automatic (on opening, then daily) or Check status (spec 0012). */
export interface DgpsCheckRun {
  /** ISO 8601, when the run started. */
  at: string;
  trigger: "automatic" | "button";
  /** False when DGPS didn't answer and the run stopped. */
  ok: boolean;
  approved: number;
  rejected: number;
  pending: number;
  unreadable: number;
  /** Due but not checked in this run (time ran out, or DGPS stopped answering). */
  remaining: number;
  /** Of the approved ones, how many are now in the gazette (spec 0013; absent from older desktop apps). */
  published?: number;
  /** Plain-language problem, when not ok. */
  problem?: string;
}

export interface Archived {
  /** ISO 8601. */
  at: string;
  by: PersonRef;
  reason?: string;
}

export interface ArchiveRequest {
  reason?: string;
}

export interface PortalUpdate {
  /** ISO 8601. */
  requestedAt: string;
  requestedBy: PersonRef;
  /** Details were edited since; Cancel change is no longer offered. */
  edited: boolean;
}

/** A group of applicants submitted to the portal together. */
export interface Batch {
  id: string;
  /** e.g. "Batch 11 Dec" or "Batch 11 Dec (2)". */
  name: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  createdBy?: PersonRef;
}

/** Saving edited details: names the version the edit started from. */
export interface UpdateApplicantRequest {
  details: ApplicantDetails;
  version: number;
}

export interface FormGeneratedRequest {
  fingerprint: string;
}
