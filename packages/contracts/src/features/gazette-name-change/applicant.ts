/**
 * Applicant data for the Gazette change-of-name feature, as exchanged between
 * the backend and its clients. See docs/specs/0001-dashboard.md.
 */

/** The six pipeline stages, in order. */
export const PIPELINE_STAGES = [
  "details_entered",
  "awaiting_documents",
  "ready_to_submit",
  "submitted",
  "approved",
  "paid",
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/** Every applicant is in exactly one stage: a pipeline stage or "needs_fix". */
export type Stage = PipelineStage | "needs_fix";

/** Where the applicant's details came from. */
export const SOURCES = ["generated_form", "handwritten_form", "agent_typed_form"] as const;
export type Source = (typeof SOURCES)[number];

/**
 * A name as written on the official form: Name | Father's/Husband's name | Surname.
 * Any part may contain more than one word (e.g. surname "DE SOUZA").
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
] as const;
export type FixAction = (typeof FIX_ACTIONS)[number];

export interface NeedsFix {
  /** Plain-language reason shown to the operator. */
  reason: string;
  action: FixAction;
  /** The stage the applicant returns to once fixed. */
  fromStage: PipelineStage;
}

export interface ApplicantSummary {
  id: string;
  oldName: PersonName;
  newName: PersonName;
  source: Source;
  stage: Stage;
  /** Present exactly when stage is "needs_fix". */
  needsFix?: NeedsFix;
  /** Portal application ID, once submitted. Digits only, no spaces. */
  applicationId?: string;
  /** Set once the applicant has been run through the automation. */
  batchId?: string;
  /** ISO 8601 timestamp. */
  updatedAt: string;
}

/** A group of applicants run through the automation together. */
export interface Batch {
  id: string;
  /** e.g. "Batch 11 Dec" or "Batch 11 Dec (2)". */
  name: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
}
