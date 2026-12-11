/**
 * @bc/core: pure domain logic, usable in the browser (web), Electron (desktop)
 * and Node (backend).
 *
 * Planned contents for gazette-name-change:
 * - Applicant field validation (required fields, address <= 100 chars, pincode starts with 4)
 * - Document naming vocabulary and "one per group" checks
 * - Application-form PDF generation (text placed over the official scanned form)
 *
 * Rules:
 * - May import only @bc/contracts.
 * - No Node-only APIs (fs, child_process) and no browser-only APIs (DOM).
 *   Anything platform-specific is passed in by the caller.
 * - One folder per feature: src/features/<feature-id>/. Features never import each other.
 */
export {};
