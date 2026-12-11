/**
 * @bc/web: the website (React, built with Vite).
 *
 * - Login, applicant list and statuses
 * - Enter applicant details; generate the application-form PDF in the browser
 *   (via @bc/core) and download it. The server never sees the PDF.
 * - No portal automation and no local folders: those live only in the desktop app.
 *
 * Rules:
 * - May import only @bc/contracts and @bc/core.
 * - Backend URL comes from build-time config, never hard-coded.
 * - One folder per feature: src/features/<feature-id>/.
 */
export {};
