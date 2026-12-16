import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import type { RoleId } from "@bc/contracts";
import { ROLES, type RoleDefinition } from "@bc/core";
import type { Config } from "./config.js";
import type { VerifyGoogle } from "./access/google.js";
import { accessRoutes } from "./access/routes.js";
import { peopleRoutes } from "./people/routes.js";
import { gazetteNameChangeRoutes, settingsRoutes } from "./features/gazette-name-change/routes.js";
import { apiNotFound, errorHandler, jsonOnly } from "./http.js";
import type { Store } from "./store/types.js";

export interface AppDeps {
  config: Config;
  store: Store;
  verifyGoogle: VerifyGoogle;
  /** ISO 8601 "now"; fixed in tests. */
  now?: () => string;
  /** Replaces the roles, e.g. to test a role scoped to its own applicants. */
  roles?: Record<RoleId, RoleDefinition>;
}

/**
 * The whole service: the API under /api and, when WEB_DIST is set, the website at every other path
 * (one Render service, spec 0003).
 */
export function createApp({ config, store, verifyGoogle, now = () => new Date().toISOString(), roles = ROLES }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Render terminates HTTPS in front of the service.

  const api = express.Router();
  api.use(jsonOnly, express.json({ limit: "100kb" }), cookieParser());
  api.get("/health", (_req, res) => {
    res.json({ status: "ok", time: now() });
  });
  // TEMPORARY (spec 0012 build step 1): can our server reach DGPS's status page? Removed before merge.
  api.get("/diag/dgps", async (_req, res) => {
    const url = "https://egazzete.mahaonline.gov.in/FORMS/CitizenApplicationStatus.aspx";
    const t0 = Date.now();
    try {
      const page = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      const html = await page.text();
      const hidden = [...html.matchAll(/<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"/g)];
      const body = new URLSearchParams(hidden.map((m) => [m[1]!, m[2]!] as [string, string]));
      body.set("ddlServiceName", "2239");
      body.set("txtApplicant", "2651990042239600378880"); // the owner's unpaid test application: no record
      body.set("txtRegistrationNumber", "");
      body.set("btnSearch", "Search");
      const cookie = (page.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
      const t1 = Date.now();
      const post = await fetch(url, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded", ...(cookie ? { cookie } : {}) }, signal: AbortSignal.timeout(10_000) });
      const result = await post.text();
      res.json({ get: { status: page.status, ms: t1 - t0, hidden: hidden.length, cookie: Boolean(cookie) }, post: { status: post.status, ms: Date.now() - t1, form: result.includes("ddlServiceName"), len: result.length } });
    } catch (e) {
      res.json({ error: String(e), ms: Date.now() - t0 });
    }
  });
  const deps = { config, store, roles, now };
  api.use(accessRoutes({ ...deps, verifyGoogle }));
  api.use("/people", peopleRoutes(deps));
  api.use("/gazette-name-change", gazetteNameChangeRoutes(deps));
  api.use("/settings", settingsRoutes(deps));
  api.use(apiNotFound);
  api.use(errorHandler);
  app.use("/api", api);

  if (config.webDist) {
    const dist = resolve(config.webDist);
    if (!existsSync(resolve(dist, "index.html"))) throw new Error(`WEB_DIST has no index.html: ${dist}`);
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    // Every other path opens the website (it routes on the client).
    app.use((req, res, next) => (req.method === "GET" ? res.sendFile(resolve(dist, "index.html")) : next()));
  }
  return app;
}
