# Plan 0003: Backend, sign-in, people and going live

Implements [spec 0003](../specs/0003-backend-login.md). Status: **draft, awaiting approval**.

## New dependencies

| Package | Used by | Why |
|---|---|---|
| `express` 5, `mongoose` 8 | backend | Same as FootieVerse. |
| `jsonwebtoken` | backend | Our own 30-day sign-in after Google confirms who it is (as FootieVerse). |
| `cookie-parser` | backend | Reads the sign-in cookie on the website. |
| `google-auth-library` | backend | Google's official check of a sign-in token (signature, app, expiry, verified email). |
| `supertest` (dev) | backend tests | Calls the API in tests without opening a port. |

The website loads Google's sign-in button script (`accounts.google.com/gsi/client`) at runtime; no
package. No scheduler package: the keep-alive is a plain 12-minute timer.

## Where each piece lives

```
packages/contracts/src/
  access.ts         PermissionName, RoleId, Scope; Person (id, email, name?, role, active,
                    lastSignInAt?, addedBy?, addedAt); Session (person + effective permissions)
  api.ts            request/response bodies and the error shape {error: {code, message, fields?}};
                    codes: unauthenticated, forbidden, not_found, invalid, conflict, no_access
  features/gazette-name-change/applicant.ts
                    Applicant gains version, createdBy/updatedBy ({id, name}), createdAt

packages/core/src/access/
  permissions.ts    the permission list, roles (Owner, Staff) with scopes; can(person, action,
                    applicant?) and inScope(person, applicant)                           (AC 1–3)
  people.ts         pure People rules: may this person change that one's role / turn them off;
                    last-Owner and OWNER_EMAIL protections; email check and normalising   (AC 12)

packages/api-client/src/
  ApiClient.ts      + session(), signInWithGoogle(credential), signOut(),
                    listPeople(), addPerson(), updatePerson(); updateApplicant takes the version.
                    New errors: ApiSignInRequired, ApiForbidden, ApiConflictError, ApiNoAccess
  http/HttpApiClient.ts   fetch-based, same-origin cookie; maps error codes to the errors above;
                          reports "waking" when a request runs past 5 s (Render cold start)
  mock/             MockApiClient gains people, a fake sign-in and versions (same rules as backend)
  contract/applicants.contract.ts, people.contract.ts
                    THE shared test suites: given a factory for a signed-in client, check every
                    behaviour. Run against MockApiClient always, and against HttpApiClient +
                    the real backend when a test MongoDB is available                   (AC 8)

apps/backend/src/
  config.ts         reads and checks the five required settings; refuses to start          (AC 4)
  app.ts            createApp({config, verifyGoogle, now}): express app with JSON errors, 404 JSON
                    for /api, /api/health; serves apps/web/dist with SPA fallback       (AC 4, 20)
  server.ts         connect Mongo, then listen; starts the keep-alive                     (AC 21)
  keepAlive.ts      every 12 min GET PUBLIC_URL/api/health
  access/
    session.ts      sign a 30-day JWT (person id only); read it from cookie or Bearer token;
                    load the person on every request, so turning off / role changes apply at once
    requirePermission.ts  middleware: 401 / 403, attaches the person                    (AC 6, 7)
    google.ts       verifyGoogle(credential) via google-auth-library; replaced by a fake in tests
    routes.ts       POST /api/auth/google, POST /api/auth/sign-out, GET /api/session     (AC 5)
  people/
    model.ts        Person (email unique, lowercased)
    routes.ts       GET/POST /api/people, PATCH /api/people/:id; OWNER_EMAIL first sign-in (AC 12)
  features/gazette-name-change/
    model.ts        Applicant document (details, stage, checklist, needsFix, version, audit)
    routes.ts       GET/POST /applicants, GET/PUT /applicants/:id, POST /applicants/:id/form-generated,
                    GET /batches (empty for now); every route checks permission + scope (AC 7–11)
  test/             test app factory: real Mongo from MONGODB_TEST_URI (fresh database per test
                    file, dropped after), fake Google, fixed clock

packages/ui/src/
  access/
    SignInPage.tsx        title, the host's Google button, the no-access message           (AC 13)
    SessionProvider.tsx   loads the session; shows SignInPage when signed out; waking/unreachable
                          screens with Try again; retries a save after signing in again (AC 13, 16)
    useCan.ts             can("applicants.create") for screens, from the session        (AC 15)
  people/PeoplePage.tsx   list, Add person, change role, Turn off (confirm) / Turn on, rules shown
                          as disabled controls with the reason                            (AC 19)
  AppShell                signed-in name, role, People (Owner only), Sign out
  dashboard / applicant   hide what the role can't do; conflict message; "Last changed by"
                                                                                      (AC 15, 17, 18)

apps/web/
  main.tsx          routes #/people; chooses the client: HttpApiClient (default, and in production)
                    or the sample client (npm run dev:sample)
  GoogleButton.tsx  loads Google's script and renders its button with GOOGLE_CLIENT_ID
                    (fetched from GET /api/session/config, so the build has no settings baked in)
  vite.config.ts    dev proxy /api → local backend on :8080

render.yaml         one free web service: build = npm ci && npm run build && web build;
                    start = node apps/backend/dist/server.js; health check /api/health;
                    env vars listed (values set by you in Render)
.github/workflows/check.yml   adds a MongoDB service container so backend tests run in CI
```

Feature isolation (decoupling rule 8) holds: access and people are shared code, not a feature; the
applicant routes stay in `features/gazette-name-change/`.

## Order of work (red → green → refactor)

1. **Contracts**: access, API error shape, applicant version and audit fields. Fix compile errors.
2. **Permissions and people rules in core, test-first** (AC 1–3, 12): roles, scopes, `can`, the
   protections (self, last Owner, `OWNER_EMAIL`).
3. **Shared contract suites + mock, test-first** (AC 8, 9, 10, 12): extract today's applicant tests
   into the shared suite, add versions, audit, scope and people; MockApiClient passes them.
4. **Backend skeleton, test-first** (AC 4, 20): config checks, health, JSON errors, Mongo test setup;
   CI gets its MongoDB.
5. **People and roles in the backend, test-first** (AC 12, part of 7): model, endpoints, rules,
   `OWNER_EMAIL` first sign-in record. Built before sign-in, as agreed; tests sign in with the fake.
6. **Google sign-in and sessions, test-first** (AC 5, 6): verify, cookie and token, sign out, every
   request loads the person.
7. **Applicants in the backend, test-first** (AC 7–11): endpoints with permission and scope, versions,
   audit, no file uploads; the shared suite passes against HttpApiClient + backend.
8. **HttpApiClient**: error mapping, waking detection (unit tests with a fake fetch).
9. **UI, test-first**: session and sign-in screens → permission-aware dashboard and applicant page
   → conflict message → last changed by (AC 13–18).
10. **People page, test-first** (AC 19).
11. **Web app**: wiring, dev proxy, `dev:sample`; run the website against a local backend.
12. **Production serving and Render**: one service serves both; `render.yaml`; keep-alive (AC 20, 21).
13. **Visual review**: sign-in, signed-in bar, People page, conflict message, desktop and phone.
14. **PR**: CI green (including the MongoDB tests), screenshots.
15. **Going live** *(with you)*: you create the Atlas cluster and the Google sign-in client (I give you the
    steps); I create the Render service through the Render connector from `render.yaml`; you paste the
    secrets into Render; first deploy; you sign in as Owner and add people; I check logs and that the
    keep-alive is running.

## Risks

- **No MongoDB in this workspace**: its download host is blocked here, so backend tests that need the
  database run in GitHub Actions (MongoDB service container) and on your Mac, not here. Everything else
  (core, mock, UI, HttpApiClient, config) runs here. If you allow `fastdl.mongodb.org` for Claude, I can run
  them here too.
- **Google sign-in client setup**: the allowed addresses must include the Render address and
  `http://localhost:5173`, or the button shows an error. Covered by the step-by-step in step 15.
- **Cold starts**: if the keep-alive misses (Render restarts, deploys), the first visit waits about a
  minute; the "Starting up" screen covers it.
- **Free-tier limits**: Render's 750 free hours a month cover one always-on service exactly; a second
  always-on free service would not fit. Atlas free tier allows 512 MB, far more than applicant records need.
- **Changing `JWT_SECRET`** signs everyone out; that's the intended way to force it if ever needed.
