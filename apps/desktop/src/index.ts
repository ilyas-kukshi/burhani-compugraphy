/**
 * @bc/desktop: Electron app, packaged for Windows (.exe) and macOS (.dmg).
 *
 * - Main process (Node): runs @bc/automation, reads/processes files in linked
 *   local folders, talks to the backend via @bc/contracts.
 * - Renderer (React): the same screens as the website plus desktop-only ones
 *   (link folder, start batch, review & pay).
 *
 * Rules:
 * - May import only @bc/contracts, @bc/core and @bc/automation.
 * - Must not import from apps/web. Shared UI, if needed later, moves to a
 *   new packages/ui package that both apps depend on.
 * - One folder per feature: src/features/<feature-id>/.
 */
export {};
