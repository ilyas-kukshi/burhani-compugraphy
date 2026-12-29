import type { Applicant, ApplicantDetails, ApplicantSummary, ConfirmWarningRequest, DocumentReport, MarkSignatureRequest, PersonRef } from "@bc/contracts";
import { movedBackAfter, reconcileStage } from "../documents/readiness.js";
import { normalizeDetails } from "./normalize.js";
import { checklistFor, detailsEditable, formNoLongerMatches, stageAfterEdit, STAGE_FOR_NEW_APPLICANT } from "./stages.js";
import { isValid, validateDetails } from "./validate.js";

/**
 * How a save changes an applicant record (specs 0002 and 0003). Pure, so the backend and the
 * sample-data client apply exactly the same rules.
 */
export type RecordResult = { ok: true; applicant: Applicant } | { ok: false; errors: Record<string, string>; message?: string };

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
  if (current.archived) return { ok: false, errors: {}, message: "It's archived; an Owner can restore it." };
  if (!detailsEditable(current)) {
    const id = current.portal?.applicationId;
    return { ok: false, errors: {}, message: id ? `This application is already on the portal (${id}); its details can't be changed here.` : current.needsFix?.action === "check_portal" ? "This application may already be on the portal. Check the portal first; its details can't be changed until then." : "This application's details can't be changed any more." };
  }
  const c = checked(input);
  if (!c.ok) return c;
  const { details } = c;
  const stage = stageAfterEdit(current, details);
  const formStillMatches = current.formFingerprint !== undefined && !formNoLongerMatches(current, details);
  const { needsFix: _needsFix, checklist: _checklist, ...rest } = current;
  return {
    ok: true,
    applicant: reconcileStage({
      ...rest,
      oldName: details.oldName,
      newName: details.newName,
      source: details.source,
      stage,
      ...(stage === "needs_fix" && current.needsFix ? { needsFix: current.needsFix } : {}),
      ...(stage === "preparing" ? { checklist: checklistFor(details, current.checklist?.documents ?? NO_DOCUMENTS, formStillMatches) } : {}),
      details,
      // Spec 0025: editing a rejected application keeps the details it was filed with.
      ...(current.portal && current.dgps?.outcome === "rejected" && !current.filedDetails ? { filedDetails: current.details } : {}),
      ...(current.portalUpdate ? { portalUpdate: { ...current.portalUpdate, edited: true } } : {}),
      version: current.version + 1,
      updatedAt: now,
      updatedBy: by,
    }),
  };
}

/** The form was generated: remember what was printed. */
export function formGeneratedRecord(current: Applicant, fingerprint: string, { by, now }: ChangeContext): Applicant {
  return reconcileStage({
    ...current,
    formFingerprint: fingerprint,
    ...(current.checklist ? { checklist: { ...current.checklist, formGenerated: true } } : {}),
    version: current.version + 1,
    updatedAt: now,
    updatedBy: by,
  });
}

const documentsOf = (a: Applicant) => a.documents ?? { confirmations: [], signatureMarks: [] };

/**
 * The desktop app reported what's in the linked folder (spec 0004). Doesn't change `version`: reports
 * arrive in the background and mustn't make someone's open edit look out of date.
 */
export function documentsReportedRecord(current: Applicant, report: DocumentReport, { now }: Pick<ChangeContext, "now">): Applicant {
  const updated = reconcileStage({ ...current, documents: { ...documentsOf(current), report, reportedAt: now } });
  return movedBackAfter(current, updated, now); // spec 0021
}

/** The operator confirmed a warning; replaces any earlier confirmation of the same rule. */
export function warningConfirmedRecord(current: Applicant, { rule, fingerprint }: ConfirmWarningRequest, { by, now }: ChangeContext): Applicant {
  const docs = documentsOf(current);
  return reconcileStage({
    ...current,
    documents: { ...docs, confirmations: [...docs.confirmations.filter((c) => c.rule !== rule), { rule, fingerprint, by, at: now }] },
  });
}

/** The operator marked an unclear signature box on a scan. */
export function signatureMarkedRecord(current: Applicant, { box, scan, signed }: MarkSignatureRequest, { by, now }: ChangeContext): Applicant {
  const docs = documentsOf(current);
  return reconcileStage({
    ...current,
    documents: { ...docs, signatureMarks: [...docs.signatureMarks.filter((m) => !(m.box === box && m.scan === scan)), { box, scan, signed, by, at: now }] },
  });
}

/** The list view of an applicant. */
export function summaryOf(applicant: Applicant): ApplicantSummary {
  const { details: _d, formFingerprint: _f, version: _v, createdAt: _ca, updatedBy: _ub, documents, portal: _p, submission: _s, payment: _pay, portalUpdate, earlier, filedDetails: _fd, filedDocuments: _fc, ...summary } = applicant;
  const report = documents?.report;
  const last = earlier?.at(-1)?.rejection;
  return {
    ...summary,
    ...(summary.stage === "ready_to_submit" && report?.folderFound && documents?.reportedAt
      ? { documentsReady: { count: report.slots.length, checkedAt: documents.reportedAt } }
      : {}),
    ...(earlier && last
      ? { filedAgain: { count: earlier.length, rejectedAt: last.decidedAt ?? last.checkedAt, ...(last.message ? { reason: last.message } : {}), applicationIds: earlier.map((e) => e.applicationId) } }
      : {}),
    ...(portalUpdate ? { updateOnPortal: { edited: portalUpdate.edited } } : {}),
  };
}
