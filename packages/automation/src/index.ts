/**
 * @bc/automation: Playwright flows for government portals. Node only.
 *
 * Planned for gazette-name-change (see docs/portals/gazette-name-change.md):
 * - Aaple Sarkar → gazette sign-in handoff (operator solves the CAPTCHA)
 * - Fill form → preview → submit → upload documents → payment summary
 * - Record application ID + district ID immediately
 * - Reopen an unpaid application by ID (edit / pay)
 * - Drive the payment gateway up to the BillDesk UPI QR, then wait for the operator
 *
 * Rules:
 * - May import only @bc/contracts and @bc/core.
 * - Must not know about Electron, the backend, HTTP APIs or any UI.
 *   Inputs come in as plain objects + file paths; progress/results go out via callbacks.
 *   This keeps it runnable from the desktop app today and from a CLI or worker later.
 * - Never enters passwords, solves CAPTCHAs or completes a payment.
 * - One folder per feature: src/features/<feature-id>/.
 */
export {};
