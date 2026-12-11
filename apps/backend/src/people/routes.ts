import { Router } from "express";
import type { AddPersonRequest, Person, PersonRef, UpdatePersonRequest } from "@bc/contracts";
import { addPersonProblem, normalizeEmail, personChangeProblem, ROLES } from "@bc/core";
import { forbidden, invalid, notFound } from "../http.js";
import { asPerson, requirePermission, requireSignIn, type AccessDeps } from "../access/session.js";

export const refOf = (p: Person): PersonRef => ({ id: p.id, name: p.name ?? p.email });

const ROLE_IDS = Object.keys(ROLES);

/** The People page's endpoints (spec 0003): Owner only. People are never deleted. */
export function peopleRoutes(deps: AccessDeps & { now: () => string }) {
  const { config, store, roles, now } = deps;
  const router = Router();
  router.use(requireSignIn(deps), requirePermission("users.manage", roles));

  const everyone = async () => (await store.people.list()).map((p) => asPerson(p, config.ownerEmail));

  router.get("/", async (_req, res) => {
    res.json(await everyone());
  });

  router.post("/", async (req, res) => {
    const { email = "", role } = (req.body ?? {}) as Partial<AddPersonRequest>;
    if (!role || !ROLE_IDS.includes(role)) throw invalid({ role: "Choose a role." });
    const problem = addPersonProblem(String(email), await everyone());
    if (problem) throw invalid({ email: problem }, problem);
    const stored = await store.people.insert({ email: normalizeEmail(String(email)), role, active: true, addedAt: now(), addedBy: refOf(req.person!) });
    res.status(201).json(asPerson(stored, config.ownerEmail));
  });

  router.patch("/:id", async (req, res) => {
    const change = (req.body ?? {}) as UpdatePersonRequest;
    if (change.role !== undefined && !ROLE_IDS.includes(change.role)) throw invalid({ role: "Choose a role." });
    if (change.active !== undefined && typeof change.active !== "boolean") throw invalid({ active: "Must be true or false." });
    const people = await everyone();
    const target = people.find((p) => p.id === req.params.id);
    if (!target) throw notFound();
    const problem = personChangeProblem(req.person!, target, change, people);
    if (problem) throw forbidden(problem);
    const updated = await store.people.update(target.id, { ...(change.role !== undefined ? { role: change.role } : {}), ...(change.active !== undefined ? { active: change.active } : {}) });
    res.json(asPerson(updated!, config.ownerEmail));
  });

  return router;
}
