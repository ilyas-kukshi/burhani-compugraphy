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
