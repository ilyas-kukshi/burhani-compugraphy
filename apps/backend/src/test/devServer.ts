/**
 * Local trial server: the real app on an in-memory store with a fake Google (credential "email|Name"),
 * serving the built website. For trying things and screenshots without MongoDB or Google. Never deployed.
 *
 *   npm run build -w @bc/web && npm run dev:fake -w @bc/backend
 *   then sign in from the browser console:
 *   fetch("/api/auth/google", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({credential: "owner@example.com|Ilyas Kukshiwala"})})
 */
import { createServer } from "node:http";
import { resolve } from "node:path";
import { createApp } from "../app.js";
import { memoryStore } from "../store/memory.js";
import { fakeGoogle, testConfig } from "./helpers.js";

const port = Number(process.env.PORT ?? 8080);
const webDist = resolve(process.env.WEB_DIST ?? "../web/dist");
const app = createApp({ config: testConfig({ port, webDist, publicUrl: `http://localhost:${port}` }), store: memoryStore(), verifyGoogle: fakeGoogle });
createServer(app).listen(port, () => console.log(`Trial server (fake Google, in memory) on http://localhost:${port}`));
