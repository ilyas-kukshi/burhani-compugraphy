/**
 * @bc/backend: Express 5 + Mongoose, deployed to Render (free web service).
 *
 * Follows the FootieVerse API layout: routes/ → controllers/ → models/,
 * MONGODB_URI from env, connect-then-listen, JWT Bearer auth, /api/health,
 * and a 12-minute keep-alive job hitting the public /api/health URL.
 *
 * Differences from FootieVerse:
 * - Refuses to start if JWT_SECRET or MONGODB_URI is missing (no hard-coded fallback).
 * - Never accepts file uploads; documents stay on the operator's computer.
 *
 * Rules:
 * - May import only @bc/contracts and @bc/core.
 * - Every endpoint's request/response shape is defined in @bc/contracts.
 * - One folder per feature: src/features/<feature-id>/ with its own routes, controllers, models.
 */
export {};
