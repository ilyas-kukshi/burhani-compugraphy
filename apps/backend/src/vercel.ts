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

type App = ReturnType<typeof createApp>;

/** The handler, around any way of building the app (tests pass one on an in-memory store). */
export function createHandler(make: () => Promise<App>) {
  let ready: Promise<App> | undefined;
  return async function handler(req: IncomingMessage, res: ServerResponse) {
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
