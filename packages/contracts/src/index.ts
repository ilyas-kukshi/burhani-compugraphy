/**
 * @bc/contracts: the only thing the backend and its clients share over the wire.
 *
 * Holds request/response types (and later, runtime schemas) for every HTTP
 * endpoint. Clients (web, desktop) and the backend import these; nothing else
 * about the backend is visible to clients. If the backend is ever split into
 * its own repo, this package goes with it as a published package.
 *
 * Rules:
 * - No imports from any other workspace package.
 * - No Node-only or browser-only APIs.
 * - One folder per feature: src/features/<feature-id>/ (e.g. gazette-name-change).
 */
export * from "./access.js";
export * from "./api.js";
export * from "./features/gazette-name-change/applicant.js";
export * from "./features/gazette-name-change/documents.js";
export * from "./features/gazette-name-change/folder.js";
export * from "./features/gazette-name-change/locations.js";
export * from "./features/gazette-name-change/submission.js";
export * from "./features/gazette-name-change/portalRun.js";
export * from "./desktop/updates.js";
export * from "./features/gazette-name-change/payment.js";
