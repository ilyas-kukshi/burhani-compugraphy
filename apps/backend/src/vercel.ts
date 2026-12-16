import type { IncomingMessage, ServerResponse } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import { googleVerifier } from "./access/google.js";
import { mongoStore } from "./store/mongo.js";

/**
 * Vercel serverless entry (api/index.js). Each cold start checks the settings, connects to MongoDB once
 * and builds the app; warm invocations reuse it. No keep-alive: functions start on demand in about a
 * second. The website is served by Vercel itself, not by this app.
 */
async function build() {
  const config = readConfig(process.env);
  const connection = await mongoose.createConnection(config.mongodbUri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 }).asPromise();
  const { webDist: _ignored, ...apiOnly } = config;
  return createApp({ config: apiOnly, store: mongoStore(connection), verifyGoogle: googleVerifier(config.googleClientId) });
}

// TEMPORARY (spec 0012 build step 1): can our server reach DGPS's status page? Removed before merge.
async function diagDgps(res: ServerResponse) {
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
      send(res, { get: { status: page.status, ms: t1 - t0, hidden: hidden.length, cookie: Boolean(cookie) }, post: { status: post.status, ms: Date.now() - t1, form: result.includes("ddlServiceName"), len: result.length } });
    } catch (e) {
      send(res, { error: String(e), ms: Date.now() - t0 });
    }
  }
function send(res: ServerResponse, body: unknown) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

type App = ReturnType<typeof createApp>;

/** The handler, around any way of building the app (tests pass one on an in-memory store). */
export function createHandler(make: () => Promise<App>) {
  let ready: Promise<App> | undefined;
  return async function handler(req: IncomingMessage, res: ServerResponse) {
    if (req.url?.startsWith("/api/diag/dgps")) return diagDgps(res);
    try {
      ready ??= make();
      const app = await ready;
      // Keep the invocation open until Express has answered.
      await new Promise<void>((resolve) => {
        res.once("finish", resolve);
        res.once("close", resolve);
        app(req, res);
      });
    } catch (e) {
      ready = undefined; // try again on the next request
      console.error("Startup failed:", e);
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: { code: "server_error", message: "The server couldn't start. Try again in a minute." } }));
    }
  };
}

export default createHandler(build);
