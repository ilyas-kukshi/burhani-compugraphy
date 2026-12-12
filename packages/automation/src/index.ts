/**
 * @bc/automation: flows for government portals. Node only.
 *
 * Rules:
 * - May import only @bc/contracts and @bc/core.
 * - Must not know about Electron, the backend, HTTP APIs or any UI. It drives a `PortalPage` the host
 *   provides (an Electron window in the app; Playwright in tests). Inputs come in as plain objects and
 *   file paths; progress and results go out through callbacks. This keeps it runnable from the desktop
 *   app today and from a CLI or worker later.
 * - Never enters passwords, solves CAPTCHAs or completes a payment.
 * - One folder per feature: src/features/<feature-id>/.
 */
export * from "./page.js";
export * from "./features/gazette-name-change/portal.js";
export * from "./features/gazette-name-change/errors.js";
export * from "./features/gazette-name-change/session.js";
export * from "./features/gazette-name-change/submit.js";
export * from "./features/gazette-name-change/run.js";
export * from "./features/gazette-name-change/readLists.js";
export * from "./features/gazette-name-change/payments/text.js";
export * from "./features/gazette-name-change/payments/history.js";
export * from "./features/gazette-name-change/payments/pay.js";
export * from "./features/gazette-name-change/payments/receipt.js";
export * from "./features/gazette-name-change/payments/payslip.js";
