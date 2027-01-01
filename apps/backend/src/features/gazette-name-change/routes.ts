import { Router, type Request } from "express";
import type { Applicant, ApplicantDetails, FormGeneratedRequest, PermissionName, UpdateApplicantRequest } from "@bc/contracts";
import {
  can,
  confirmationProblem,
  documentsReportedRecord,
  changeCancelledRecord,
  changeRequestedRecord,
  filedAgainRecord,
  archiveProblem,
  archivedRefuses,
  DGPS_SYSTEM,
  dgpsAnswerProblem,
  dgpsReportedRecord,
  dgpsRunProblem,
  type DgpsAnswer,
  approvalPageRecord,
  approvalPagesProblem,
  gazettePagesProblem,
  gazettePagesRecord,
  ARCHIVED_MESSAGE,
  archivedRecord,
  restoredRecord,
  editedApplicantRecord,
  formGeneratedRecord,
  newApplicantRecord,
  reportProblem,
  signatureMarkProblem,
  signatureMarkedRecord,
  summaryOf,
  warningConfirmedRecord,
  applySubmissionEvent,
  paidRecord,
  paymentProblem,
  batchNameFor,
  indiaDayMonth,
  portalAccountProblems,
  submissionEventProblem,
  type RecordResult,
} from "@bc/core";
import type { DgpsCheckRun, RecordPaymentRequest } from "@bc/contracts";
import type { ConfirmWarningRequest, CreateBatchRequest, DocumentReport, MarkApprovalPagesRequest, MarkGazettePagesRequest, MarkSignatureRequest, PortalAccountInput, SubmissionEvent } from "@bc/contracts";
import { conflict, forbidden, invalid, notFound } from "../../http.js";
import { ensureSerials } from "./serials.js";
import { requirePermission, requireSignIn, type AccessDeps } from "../../access/session.js";
import { refOf } from "../../people/routes.js";

/** Gazette change-of-name applicants (specs 0002, 0003). Every route checks permission and scope. */
export function gazetteNameChangeRoutes(deps: AccessDeps & { now: () => string }) {
  const { store, roles, now } = deps;
  const router = Router();
  router.use(requireSignIn(deps));

  // Spec 0012: DGPS's decision. The desktop app asks DGPS (it doesn't answer cloud servers) and reports here.
  router.get("/dgps-check", requirePermission("applicants.view", roles), async (_req, res) => {
    res.json((await store.settings.lastDgpsCheck()) ?? null);
  });
  router.put("/dgps-check", requirePermission("applicants.pay", roles), async (req, res) => {
    const problem = dgpsRunProblem(req.body);
    if (problem) throw invalid({ run: problem }, problem);
    await store.settings.saveDgpsCheck(req.body as DgpsCheckRun);
    res.json(req.body);
  });

  /** 404 if missing or outside what the person may see; 403 if visible but the action isn't allowed. */
  async function applicantFor(req: Request, action: PermissionName): Promise<Applicant> {
    const found = await store.applicants.byId(String(req.params.id));
    if (!found || !can(req.person!, "applicants.view", found, roles)) throw notFound();
    if (!can(req.person!, action, found, roles)) throw forbidden();
    if (archivedRefuses(found, action)) throw invalid({}, ARCHIVED_MESSAGE);
    return found;
  }

  const saved = (result: RecordResult) => {
    if (!result.ok) throw invalid(result.errors, result.message);
    return result.applicant;
  };

  const context = (req: Request) => ({ by: refOf(req.person!), now: now() });

  router.get("/applicants", requirePermission("applicants.view", roles), async (req, res) => {
    await ensureSerials(store);
    // Spec 0011: archived applicants are left out; ?archived=true lists only them, for Owners.
    const archivedOnly = req.query.archived === "true";
    if (archivedOnly && !can(req.person!, "applicants.restore", undefined, roles)) throw forbidden();
    const visible = (await store.applicants.list()).filter((a) => Boolean(a.archived) === archivedOnly && can(req.person!, "applicants.view", a, roles));
    res.json(visible.map(summaryOf));
  });

  router.post("/applicants", requirePermission("applicants.create", roles), async (req, res) => {
    await ensureSerials(store);
    const applicant = { ...saved(newApplicantRecord(store.applicants.newId(), req.body as ApplicantDetails, context(req))), serial: await store.settings.nextSerial() };
    await store.applicants.insert(applicant);
    res.status(201).json(applicant);
  });

  router.get("/applicants/:id", requirePermission("applicants.view", roles), async (req, res) => {
    res.json(await applicantFor(req, "applicants.view"));
  });

  router.put("/applicants/:id", requirePermission("applicants.edit", roles), async (req, res) => {
    const { details, version } = (req.body ?? {}) as Partial<UpdateApplicantRequest>;
    if (!details || typeof version !== "number") throw invalid({}, "Send the details and the version they were edited from.");
    const current = await applicantFor(req, "applicants.edit");
    if (current.version !== version) throw conflict();
    const updated = saved(editedApplicantRecord(current, details, context(req)));
    if (!(await store.applicants.replaceIfVersion(updated, version))) throw conflict();
    res.json(updated);
  });

  router.post("/applicants/:id/form-generated", requirePermission("applicants.generateForm", roles), async (req, res) => {
    const { fingerprint } = (req.body ?? {}) as Partial<FormGeneratedRequest>;
    if (typeof fingerprint !== "string" || !fingerprint) throw invalid({ fingerprint: "Required." });
    const current = await applicantFor(req, "applicants.generateForm");
    const updated = formGeneratedRecord(current, fingerprint, context(req));
    if (!(await store.applicants.replaceIfVersion(updated, current.version))) throw conflict();
    res.json(updated);
  });

  /**
   * Document changes (spec 0004) don't bump `version`, so a background report never makes someone's open
   * edit look out of date; the write still only lands if no edit slipped in since it was read.
   */
  async function saveDocuments(req: Request, change: (current: Applicant) => Applicant) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await applicantFor(req, "applicants.edit");
      const updated = change(current);
      if (await store.applicants.replaceIfVersion(updated, current.version)) return updated;
    }
    throw conflict();
  }

  router.put("/applicants/:id/documents", requirePermission("applicants.edit", roles), async (req, res) => {
    const problem = reportProblem(req.body);
    if (problem) throw invalid({ report: problem }, problem);
    res.json(await saveDocuments(req, (current) => documentsReportedRecord(current, req.body as DocumentReport, { now: now() })));
  });

  router.post("/applicants/:id/confirmations", requirePermission("applicants.edit", roles), async (req, res) => {
    const problem = confirmationProblem(req.body);
    if (problem) throw invalid({ confirmation: problem }, problem);
    res.json(await saveDocuments(req, (current) => warningConfirmedRecord(current, req.body as ConfirmWarningRequest, context(req))));
  });

  router.post("/applicants/:id/signature-marks", requirePermission("applicants.edit", roles), async (req, res) => {
    const problem = signatureMarkProblem(req.body);
    if (problem) throw invalid({ mark: problem }, problem);
    res.json(await saveDocuments(req, (current) => signatureMarkedRecord(current, req.body as MarkSignatureRequest, context(req))));
  });

  /** Submission events (spec 0005): like document reports, they don't bump `version`. */
  router.post("/applicants/:id/submission-events", requirePermission("applicants.submit", roles), async (req, res) => {
    const problem = submissionEventProblem(req.body);
    if (problem) throw invalid({ event: problem }, problem);
    const event = req.body as SubmissionEvent;
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await applicantFor(req, "applicants.submit");
      const result = applySubmissionEvent(current, event, context(req));
      if (!result.ok) throw result.code === "conflict" ? conflict(result.message) : invalid({ event: result.message }, result.message);
      if (await store.applicants.replaceIfVersion(result.applicant, current.version)) {
        res.json(result.applicant);
        return;
      }
    }
    throw conflict();
  });

  /** The portal shows the application as paid (spec 0006). Doesn't bump `version`. */
  // Spec 0010: change a submitted application, or cancel the change.
  for (const [path, record] of [
    ["change", changeRequestedRecord],
    ["cancel-change", changeCancelledRecord],
    // Spec 0025: a new application after a DGPS rejection.
    ["file-again", filedAgainRecord],
  ] as const) {
    router.post(`/applicants/:id/${path}`, requirePermission("applicants.submit", roles), async (req, res) => {
      const current = await applicantFor(req, "applicants.submit");
      const result = record(current, context(req));
      if (!result.ok) throw invalid({}, result.message);
      if (result.applicant !== current && !(await store.applicants.replaceIfVersion(result.applicant, current.version))) throw conflict();
      res.json(result.applicant);
    });
  }

  // Spec 0011: archive (soft delete) and restore.
  router.post("/applicants/:id/archive", requirePermission("applicants.archive", roles), async (req, res) => {
    const body = req.body ?? {};
    const problem = archiveProblem(body);
    if (problem) throw invalid({ reason: problem }, problem);
    const current = await applicantFor(req, "applicants.archive");
    const result = archivedRecord(current, body, context(req));
    if (!result.ok) throw invalid({}, result.message);
    if (!(await store.applicants.replaceIfVersion(result.applicant, current.version))) throw conflict();
    res.json(result.applicant);
  });

  router.post("/applicants/:id/restore", requirePermission("applicants.restore", roles), async (req, res) => {
    const current = await applicantFor(req, "applicants.restore");
    const result = restoredRecord(current, context(req));
    if (!result.ok) throw invalid({}, result.message);
    if (!(await store.applicants.replaceIfVersion(result.applicant, current.version))) throw conflict();
    res.json(result.applicant);
  });

  router.post("/applicants/:id/dgps", requirePermission("applicants.pay", roles), async (req, res) => {
    const problem = dgpsAnswerProblem(req.body);
    if (problem) throw invalid({ answer: problem }, problem);
    const current = await applicantFor(req, "applicants.pay");
    const result = dgpsReportedRecord(current, req.body as DgpsAnswer, { by: DGPS_SYSTEM, now: now() });
    if (!result.ok) throw invalid({}, result.message);
    if (result.applicant !== current && !(await store.applicants.replaceIfVersion(result.applicant, current.version))) throw conflict();
    res.json(result.applicant);
  });

  router.post("/applicants/:id/payment", requirePermission("applicants.pay", roles), async (req, res) => {
    const problem = paymentProblem(req.body);
    if (problem) throw invalid({ payment: problem }, problem);
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await applicantFor(req, "applicants.pay");
      const result = paidRecord(current, req.body as RecordPaymentRequest, context(req));
      if (!result.ok) throw invalid({ payment: result.message }, result.message);
      if (result.applicant === current || (await store.applicants.replaceIfVersion(result.applicant, current.version))) {
        res.json(result.applicant);
        return;
      }
    }
    throw conflict();
  });

  /** The same change to one of many applicants: trying again if someone else changed it meanwhile. */
  async function changeOne(req: Request, id: string, record: (found: Applicant) => { ok: true; applicant: Applicant } | { ok: false; message: string }) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const found = await store.applicants.byId(id);
      if (!found || !can(req.person!, "applicants.view", found, roles)) throw notFound();
      const result = record(found);
      if (!result.ok) throw invalid({}, result.message);
      if (result.applicant === found || (await store.applicants.replaceIfVersion(result.applicant, found.version))) return;
    }
    throw conflict();
  }

  // Spec 0023: whose gazette pages are made. Anyone who sees an applicant may make their pages (spec 0013).
  router.post("/gazette-pages", requirePermission("applicants.view", roles), async (req, res) => {
    const problem = gazettePagesProblem(req.body);
    if (problem) throw invalid({ gazettePages: problem }, problem);
    const { ids, made } = req.body as MarkGazettePagesRequest;
    for (const id of new Set(ids)) await changeOne(req, id, (found) => gazettePagesRecord(found, made, context(req)));
    res.status(204).end();
  });

  // Spec 0027: whose approval pages are printed. Anyone who sees an applicant may print theirs.
  router.post("/approval-pages", requirePermission("applicants.view", roles), async (req, res) => {
    const problem = approvalPagesProblem(req.body);
    if (problem) throw invalid({ approvalPages: problem }, problem);
    const { ids, printed } = req.body as MarkApprovalPagesRequest;
    for (const id of new Set(ids)) await changeOne(req, id, (found) => approvalPageRecord(found, printed, context(req)));
    res.status(204).end();
  });

  router.get("/batches", requirePermission("applicants.view", roles), async (_req, res) => {
    res.json(await store.batches.list());
  });

  router.post("/batches", requirePermission("applicants.submit", roles), async (req, res) => {
    const { applicantIds } = (req.body ?? {}) as Partial<CreateBatchRequest>;
    if (!Array.isArray(applicantIds) || applicantIds.length === 0 || applicantIds.length > 200 || !applicantIds.every((id) => typeof id === "string")) {
      throw invalid({ applicantIds: "Choose the applicants to submit." });
    }
    for (const id of applicantIds) {
      const found = await store.applicants.byId(id);
      if (!found || !can(req.person!, "applicants.view", found, roles)) throw notFound();
      if (!can(req.person!, "applicants.submit", found, roles)) throw forbidden();
      if (archivedRefuses(found, "applicants.submit")) throw invalid({ applicantIds: "An archived applicant can't be submitted." });
    }
    const createdAt = now();
    const { day, monthIndex } = indiaDayMonth(createdAt);
    const name = batchNameFor(day, monthIndex, (await store.batches.list()).map((b) => b.name));
    res.status(201).json(await store.batches.insert({ name, createdAt, createdBy: refOf(req.person!) }));
  });

  return router;
}

/** Settings → Portal account (spec 0005): anyone signed in may read it; only an Owner changes it. */
export function settingsRoutes(deps: AccessDeps & { now: () => string }) {
  const { store, roles, now } = deps;
  const router = Router();
  router.use(requireSignIn(deps));

  router.get("/portal-account", async (_req, res) => {
    res.json((await store.settings.portalAccount()) ?? null);
  });

  router.put("/portal-account", requirePermission("settings.manage", roles), async (req, res) => {
    const body = (req.body ?? {}) as Partial<PortalAccountInput>;
    const input: PortalAccountInput = {
      username: String(body.username ?? "").trim(),
      salutation: body.salutation as PortalAccountInput["salutation"],
      dateOfBirth: String(body.dateOfBirth ?? "").trim(),
      gender: body.gender as PortalAccountInput["gender"],
      email: String(body.email ?? "").trim().toLowerCase(),
    };
    const problems = portalAccountProblems(input, new Date(now()));
    if (Object.keys(problems).length) throw invalid(problems);
    const saved = { ...input, updatedAt: now(), updatedBy: refOf(req.person!) };
    await store.settings.savePortalAccount(saved);
    res.json(saved);
  });

  return router;
}
