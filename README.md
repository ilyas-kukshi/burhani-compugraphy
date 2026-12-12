# Burhani Compugraphy

Automation platform for Burhani Compugraphy. The first feature automates **Maharashtra Gazette
"Change in Name" applications** on Aaple Sarkar: enter applicant details, generate the application
form, run the portal filling and document uploads in batches, then review, edit and pay each
application. More automations will be added as separate features.

> Status: dashboard, new applicant with form generation, and the backend with Google sign-in and
> people/roles are built (specs 0001–0003). Desktop app and portal automation are next.

## Layout

```
apps/
  backend/      Express 5 + MongoDB REST API (a Vercel function). Details and statuses only, no files.
  web/          React website: enter details, generate forms, review statuses.
  desktop/      Electron app (Windows + macOS): the website's screens plus local folders and automation.
packages/
  contracts/    API request/response types shared by backend and clients.
  core/         Domain logic for browser + Node: validation, document rules, form PDF generation.
  automation/   Playwright portal flows. Runs inside the desktop app.
docs/
  architecture.md                  Overall design and key decisions
  decoupling.md                    Dependency rules that keep parts separable
  features/gazette-name-change.md  v1 feature spec
  portals/gazette-name-change.md   How the portal behaves (URLs, fields, upload slots, recovery)
scripts/
  check-boundaries.mjs             Enforces docs/decoupling.md
tests/contract/                    Shared suites: the backend and the sample client must behave the same
vercel.json, api/                  Vercel: website as static files, the API as one function
```

## Getting started

Requires Node 22 (`.nvmrc`).

```bash
npm install
npm run check                      # boundaries + TypeScript build + all tests
npm run dev:sample -w @bc/web      # the website on sample data, no backend needed
npm run dev -w @bc/web             # the website against a backend on :8080 (see apps/backend/.env.example)
```

### Desktop app

```bash
npm run start -w @bc/desktop     # build and open the desktop app (BC_BACKEND_URL to use another backend)
npm run dist -w @bc/desktop      # build an installer for this computer into apps/desktop/release/
```

**Installing**: download the latest installer from
https://github.com/ilyas-kukshi/burhani-compugraphy-releases/releases/latest (Mac: the `.dmg` for your
processor, `arm64` for Apple Silicon; Windows: the `setup.exe`). After that the app **updates itself**
(spec 0007): it checks when it opens and every 2 hours, downloads in the background, and shows "Update
ready · Restart to update". Settings → About this app shows the version.

The app has no paid signature, so the first open shows a warning once:

- **Mac:** open the app, click **Done** on the warning, then System Settings → Privacy & Security →
  **Open Anyway** next to "Burhani Compugraphy", and confirm. Keep the app in **Applications** so it can
  update itself.
- **Windows:** on "Windows protected your PC", click **More info → Run anyway**.

**Actions minutes**: Mac and Windows builds run only when publishing (they count 10x and 2x on a private
repo); pull requests run the Linux checks, including the desktop end-to-end test in Electron.

**Releases**: the desktop workflow publishes each merge to main as `0.1.<run number>` to the releases
repo (proof-of-concept mode). For release mode (v1), set the repository variable `AUTO_RELEASE` to
`false` (Settings → Secrets and variables → Actions → Variables); then publish with Actions → desktop →
**Run workflow** on main. Publishing uses the `RELEASES_TOKEN` secret (write access to the releases repo
only).

Submitting to Aaple Sarkar (spec 0005) runs in a hidden window inside the app. Its tests use a fake
portal (`packages/automation/src/test/fakePortal.ts`): `npx vitest run packages/automation` drives Chrome
against it, and `npm run portal-e2e -w @bc/desktop` runs the same flow inside Electron (CI does both).

Paying (spec 0006): **Pay** on a submitted row takes the portal window to the UPI QR and stops; the
operator scans it with their phone. The app marks the applicant Paid only when the portal's own list
shows the payment date, then saves the receipt in the applicant's folder. **Check payments** on the
Submitted tab picks up payments made outside the app.

Backend tests run on an in-memory store everywhere, and on a real MongoDB when `MONGODB_TEST_URI` is set
(CI does this). Going live: [docs/going-live.md](docs/going-live.md).

## Ground rules

- **No applicant data or documents in the repo or on the server.** Documents stay in local folders on
  the operator's computer.
- **No secrets in the repo.** Each app has a `.env.example`; real values go in `.env` (git-ignored) or
  the Vercel project settings.
- **Automation never enters passwords, solves CAPTCHAs or completes payments.** The operator does those.
- Keep parts decoupled. `npm run check:boundaries` must pass (see [docs/decoupling.md](docs/decoupling.md)).
