import { Router, type Request } from "express";
import type { Applicant, ApplicantDetails, FormGeneratedRequest, PermissionName, UpdateApplicantRequest } from "@bc/contracts";
import { can, editedApplicantRecord, formGeneratedRecord, newApplicantRecord, summaryOf, type RecordResult } from "@bc/core";
import { conflict, forbidden, invalid, notFound } from "../../http.js";
import { requirePermission, requireSignIn, type AccessDeps } from "../../access/session.js";
import { refOf } from "../../people/routes.js";

/** Gazette change-of-name applicants (specs 0002, 0003). Every route checks permission and scope. */
export function gazetteNameChangeRoutes(deps: AccessDeps & { now: () => string }) {
  const { store, roles, now } = deps;
  const router = Router();
  router.use(requireSignIn(deps));

  /** 404 if missing or outside what the person may see; 403 if visible but the action isn't allowed. */
  async function applicantFor(req: Request, action: PermissionName): Promise<Applicant> {
    const found = await store.applicants.byId(String(req.params.id));
    if (!found || !can(req.person!, "applicants.view", found, roles)) throw notFound();
    if (!can(req.person!, action, found, roles)) throw forbidden();
    return found;
  }

  const saved = (result: RecordResult) => {
    if (!result.ok) throw invalid(result.errors);
    return result.applicant;
  };

  const context = (req: Request) => ({ by: refOf(req.person!), now: now() });

  router.get("/applicants", requirePermission("applicants.view", roles), async (req, res) => {
    const visible = (await store.applicants.list()).filter((a) => can(req.person!, "applicants.view", a, roles));
    res.json(visible.map(summaryOf));
  });

  router.post("/applicants", requirePermission("applicants.create", roles), async (req, res) => {
    const applicant = saved(newApplicantRecord(store.applicants.newId(), req.body as ApplicantDetails, context(req)));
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

  // Batches come with submitting (spec 0005).
  router.get("/batches", requirePermission("applicants.view", roles), (_req, res) => {
    res.json([]);
  });

  return router;
}
