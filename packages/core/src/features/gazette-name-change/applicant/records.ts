import type { Applicant, ApplicantDetails, ApplicantSummary, PersonRef } from "@bc/contracts";
import { normalizeDetails } from "./normalize.js";
import { checklistFor, formNoLongerMatches, stageAfterEdit, STAGE_FOR_NEW_APPLICANT } from "./stages.js";
import { isValid, validateDetails } from "./validate.js";

/**
 * How a save changes an applicant record (specs 0002 and 0003). Pure, so the backend and the
 * sample-data client apply exactly the same rules.
 */
export type RecordResult = { ok: true; applicant: Applicant } | { ok: false; errors: Record<string, string> };

export interface ChangeContext {
  by: PersonRef;
  /** ISO 8601. */
  now: string;
}

const NO_DOCUMENTS = { linked: false, checked: 0, total: 0 };

function checked(input: ApplicantDetails): { ok: true; details: ApplicantDetails } | { ok: false; errors: Record<string, string> } {
  const check = validateDetails(input);
  if (!isValid(check)) return { ok: false, errors: check.errors as Record<string, string> };
  return { ok: true, details: normalizeDetails(input) };
}

/** A new applicant: always Preparing, version 1. */
export function newApplicantRecord(id: string, input: ApplicantDetails, { by, now }: ChangeContext): RecordResult {
  const c = checked(input);
  if (!c.ok) return c;
  const { details } = c;
  return {
    ok: true,
    applicant: {
      id,
      oldName: details.oldName,
      newName: details.newName,
      source: details.source,
      stage: STAGE_FOR_NEW_APPLICANT,
      checklist: checklistFor(details, NO_DOCUMENTS, false),
      details,
      version: 1,
      createdAt: now,
      createdBy: by,
      updatedAt: now,
      updatedBy: by,
    },
  };
}

/** Edited details: stage per the edit rules; the form counts as generated only while it still matches. */
export function editedApplicantRecord(current: Applicant, input: ApplicantDetails, { by, now }: ChangeContext): RecordResult {
  const c = checked(input);
  if (!c.ok) return c;
  const { details } = c;
  const stage = stageAfterEdit(current, details);
  const formStillMatches = current.formFingerprint !== undefined && !formNoLongerMatches(current, details);
  const { needsFix: _needsFix, checklist: _checklist, ...rest } = current;
  return {
    ok: true,
    applicant: {
      ...rest,
      oldName: details.oldName,
      newName: details.newName,
      source: details.source,
      stage,
      ...(stage === "needs_fix" && current.needsFix ? { needsFix: current.needsFix } : {}),
      ...(stage === "preparing" ? { checklist: checklistFor(details, current.checklist?.documents ?? NO_DOCUMENTS, formStillMatches) } : {}),
      details,
      version: current.version + 1,
      updatedAt: now,
      updatedBy: by,
    },
  };
}

/** The form was generated: remember what was printed. */
export function formGeneratedRecord(current: Applicant, fingerprint: string, { by, now }: ChangeContext): Applicant {
  return {
    ...current,
    formFingerprint: fingerprint,
    ...(current.checklist ? { checklist: { ...current.checklist, formGenerated: true } } : {}),
    version: current.version + 1,
    updatedAt: now,
    updatedBy: by,
  };
}

/** The list view of an applicant. */
export function summaryOf(applicant: Applicant): ApplicantSummary {
  const { details: _d, formFingerprint: _f, version: _v, createdAt: _ca, createdBy: _cb, updatedBy: _ub, ...summary } = applicant;
  return summary;
}
