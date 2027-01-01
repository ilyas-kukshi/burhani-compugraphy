/**
 * @bc/core: pure domain logic, usable in the browser (web), Electron (desktop)
 * and Node (backend).
 *
 * Rules:
 * - May import only @bc/contracts.
 * - No Node-only APIs (fs, child_process) and no browser-only APIs (DOM).
 *   Anything platform-specific is passed in by the caller.
 * - One folder per feature: src/features/<feature-id>/. Features never import each other.
 */
export * from "./features/gazette-name-change/dashboard/applicationId.js";
export * from "./features/gazette-name-change/dashboard/batches.js";
export * from "./features/gazette-name-change/dashboard/filter.js";
export * from "./features/gazette-name-change/dashboard/selection.js";
export * from "./features/gazette-name-change/dashboard/stages.js";
export * from "./features/gazette-name-change/dashboard/summary.js";
export * from "./features/gazette-name-change/dashboard/tabs.js";
export * from "./features/gazette-name-change/applicant/normalize.js";
export * from "./features/gazette-name-change/applicant/validate.js";
export * from "./features/gazette-name-change/applicant/stages.js";
export * from "./features/gazette-name-change/applicant/duplicates.js";
export * from "./features/gazette-name-change/applicant/reasons.js";
export * from "./features/gazette-name-change/applicant/records.js";
export * from "./features/gazette-name-change/documents/slots.js";
export * from "./features/gazette-name-change/documents/checks.js";
export * from "./features/gazette-name-change/documents/fingerprints.js";
export * from "./features/gazette-name-change/documents/readiness.js";
export * from "./features/gazette-name-change/documents/report.js";
export * from "./features/gazette-name-change/signatures/gray.js";
export * from "./features/gazette-name-change/signatures/frame.js";
export * from "./features/gazette-name-change/signatures/check.js";
export * from "./access/permissions.js";
export * from "./access/people.js";
export * from "./access/pkce.js";
export * from "./features/gazette-name-change/locations/cascade.js";
export * from "./features/gazette-name-change/form/fields.js";
export * from "./features/gazette-name-change/form/layout.js";
export * from "./features/gazette-name-change/submission/liveLists.js";
export * from "./features/gazette-name-change/submission/fields.js";
export * from "./features/gazette-name-change/submission/portalAccount.js";
export * from "./features/gazette-name-change/submission/ready.js";
export * from "./features/gazette-name-change/submission/resume.js";
export * from "./features/gazette-name-change/submission/outcomes.js";
export * from "./features/gazette-name-change/submission/records.js";
export * from "./desktop/updates.js";
export * from "./features/gazette-name-change/payments/history.js";
export * from "./features/gazette-name-change/payments/records.js";
export * from "./features/gazette-name-change/update/records.js";
export * from "./features/gazette-name-change/fileAgain/records.js";
export * from "./features/gazette-name-change/archive/records.js";
export * from "./features/gazette-name-change/dgps/status.js";
export * from "./features/gazette-name-change/dgps/records.js";
export * from "./features/gazette-name-change/dgps/approvalPages.js";
export * from "./features/gazette-name-change/gazette/entry.js";
export * from "./features/gazette-name-change/gazette/pages.js";
export * from "./features/gazette-name-change/dashboard/serial.js";
