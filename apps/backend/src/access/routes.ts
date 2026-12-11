import { Router } from "express";
import { randomBytes } from "node:crypto";
import { API_MESSAGES, type DesktopCodeRequest, type DesktopTokenRequest, type GoogleSignInRequest, type SignInResponse } from "@bc/contracts";
import { isPkceValue, normalizeEmail, pkceChallenge } from "@bc/core";
import { HttpError, invalid, unauthenticated } from "../http.js";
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

  // Desktop sign-in (spec 0004): the signed-in website asks for a one-time code for the app…
  router.post("/auth/desktop-code", requireSignIn(deps), async (req, res) => {
    const { challenge } = (req.body ?? {}) as Partial<DesktopCodeRequest>;
    if (!isPkceValue(challenge)) throw invalid({ challenge: "Must be a PKCE challenge." });
    const code = randomBytes(24).toString("base64url");
    await store.desktopCodes.put(code, { personId: req.person!.id, challenge, expiresAt: Date.now() + 2 * 60 * 1000 });
    res.json({ code });
  });

  // …and the app trades it, with its verifier, for a 30-day token.
  router.post("/auth/desktop-token", async (req, res) => {
    const { code, verifier } = (req.body ?? {}) as Partial<DesktopTokenRequest>;
    const expired = unauthenticated("That sign-in link has expired or was already used. Sign in again from the app.");
    if (typeof code !== "string" || !isPkceValue(verifier)) throw expired;
    const entry = await store.desktopCodes.take(code);
    if (!entry || entry.expiresAt < Date.now() || (await pkceChallenge(verifier)) !== entry.challenge) throw expired;
    const stored = await store.people.byId(entry.personId);
    const person = stored && asPerson(stored, config.ownerEmail);
    if (!person || !person.active) throw expired;
    const response: SignInResponse = { session: sessionOf(person, roles), token: signToken(person.id, config.jwtSecret) };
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
