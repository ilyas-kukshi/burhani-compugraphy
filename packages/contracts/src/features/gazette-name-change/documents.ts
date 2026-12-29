import type { PersonRef } from "../../access.js";

/**
 * Documents (spec 0004). Files stay on the operator's computer; the server only learns which upload
 * slots are filled, how many file problems there are, and the operator's decisions.
 */

/** Upload slots on the portal. A slot id is "<group>" or "<group>:<kind>", e.g. "photo_proof:aadhaar". */
export const SLOT_KINDS = {
  photo: [],
  photo_proof: ["aadhaar", "pan", "driving-licence", "election-card", "passport"],
  address_proof: ["aadhaar", "electricity-bill", "ration-card"],
  legal: ["affidavit", "marriage-certificate", "leaving-certificate", "birth-certificate"],
  age_proof: ["birth-certificate", "lc-bonafide"],
  application_form: [],
} as const satisfies Record<string, readonly string[]>;

export type SlotGroup = keyof typeof SLOT_KINDS;
export type SlotId = { [G in SlotGroup]: (typeof SLOT_KINDS)[G][number] extends never ? G : `${G}:${(typeof SLOT_KINDS)[G][number]}` }[SlotGroup];

/** Warnings the operator confirms instead of fixing (spec 0004, checks 5–7). */
export const WARNING_RULES = ["no_legal_document", "minor_without_age_proof", "middle_name_without_affidavit"] as const;
export type WarningRule = (typeof WARNING_RULES)[number];

/** Signature boxes on the application form; "guardian" only for minors. */
export const SIGNATURE_BOXES = ["old_name", "new_name", "guardian"] as const;
export type SignatureBox = (typeof SIGNATURE_BOXES)[number];
export type SignatureResult = "signed" | "empty" | "unclear";

/** What the desktop app found in a linked folder. No files, paths, names or images. */
export interface DocumentReport {
  /** False when the app reports the folder is gone (moved or deleted). */
  folderFound: boolean;
  /** Slots with exactly one usable file. */
  slots: SlotId[];
  /** File problems the operator must fix: unknown names, duplicates, missing pages, files that can't be prepared. */
  fileProblems: number;
  /** Slots prepared as PDF: an update on the portal takes only JPG (spec 0010). */
  pdfSlots?: SlotId[];
  /** The signature check on the application-form scan; `scan` identifies that scan (a content hash). */
  signatures?: { scan: string; boxes: Partial<Record<SignatureBox, SignatureResult>> };
  /** One fingerprint of all the documents' contents, to tell whether they changed (spec 0025). */
  contents?: string;
}

/** A warning confirmed by the operator; `fingerprint` is what it was about, so changes clear it. */
export interface WarningConfirmation {
  rule: WarningRule;
  fingerprint: string;
  by: PersonRef;
  at: string;
}

/** The operator's decision on an "unclear" signature box, for one scan. */
export interface SignatureMark {
  box: SignatureBox;
  scan: string;
  signed: boolean;
  by: PersonRef;
  at: string;
}

/** Everything the server keeps about an applicant's documents. */
export interface ApplicantDocuments {
  report?: DocumentReport;
  /** ISO 8601, when the last report arrived. */
  reportedAt?: string;
  confirmations: WarningConfirmation[];
  signatureMarks: SignatureMark[];
}

export interface ConfirmWarningRequest {
  rule: WarningRule;
  fingerprint: string;
}

export interface MarkSignatureRequest {
  box: SignatureBox;
  scan: string;
  signed: boolean;
}
