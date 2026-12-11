import { Router } from "express";
import { API_MESSAGES, type GoogleSignInRequest, type SignInResponse } from "@bc/contracts";
import { normalizeEmail } from "@bc/core";
import { HttpError, unauthenticated } from "../http.js";
import type { VerifyGoogle } from "./google.js";
import { asPerson, clearSessionCookie, requireSignIn, sessionOf, setSessionCookie, signToken, type AccessDeps } from "./session.js";

const signInFailed = "Google sign-in didn't work. Try again.";

/** Sign in with Google, sign out, and who's signed in (spec 0003). */
export function accessRoutes(deps: AccessDeps & { verifyGoogle: VerifyGoogle; now: () => string }) {
  const { config, store, roles, verifyGoogle, now } = deps;
  const router = Router();

  router.get("/public-config", (_req, res) => {
    res.json({ googleClientId: config.googleClientId });
  });

  router.post("/auth/google", async (req, res) => {
    const { credential, mode = "cookie" } = (req.body ?? {}) as Partial<GoogleSignInRequest>;
    if (typeof credential !== "string" || !credential) throw unauthenticated(signInFailed);
    let identity;
    try {
      identity = await verifyGoogle(credential);
    } catch {
      throw unauthenticated(signInFailed);
    }
    const email = normalizeEmail(identity.email);
    let stored = await store.people.byEmail(email);
    if (!stored && email === config.ownerEmail) {
      stored = await store.people.insert({ email, role: "owner", active: true, addedAt: now() });
    }
    if (!stored || !asPerson(stored, config.ownerEmail).active) throw new HttpError(403, "no_access", API_MESSAGES.noAccess(email));
    stored = (await store.people.update(stored.id, { lastSignInAt: now(), ...(identity.name ? { name: identity.name } : {}) }))!;
    const person = asPerson(stored, config.ownerEmail);
    const token = signToken(person.id, config.jwtSecret);
    const response: SignInResponse = { session: sessionOf(person, roles) };
    if (mode === "token") response.token = token;
    else setSessionCookie(res, token, config);
    res.json(response);
  });

  router.post("/auth/sign-out", (_req, res) => {
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.get("/session", requireSignIn(deps), (req, res) => {
    res.json(sessionOf(req.person!, roles));
  });

  return router;
}
