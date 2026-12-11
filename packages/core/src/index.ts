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
export * from "./features/gazette-name-change/dashboard/seen.js";
export * from "./features/gazette-name-change/dashboard/selection.js";
export * from "./features/gazette-name-change/dashboard/stages.js";
export * from "./features/gazette-name-change/dashboard/summary.js";
