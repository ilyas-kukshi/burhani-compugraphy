# Plan 0005: Aaple Sarkar login, submitting to the portal, batches

Implements [spec 0005](../specs/0005-portal-submission.md). Status: **approved** (2026-12-12).

## Approach in one paragraph

The portal steps live in `@bc/automation` as plain TypeScript that drives a small **`PortalPage`**
interface (open, fill, choose, tick, click, attach files, read, wait, answer a confirm box, screenshot).
The desktop app implements `PortalPage` on an Electron window using Chromium's own control channel
(`webContents.debugger`), so the app ships **no second browser** and opens **no debugging port**. Tests
implement the same interface with Playwright against a **fake portal** (a small Express server that
copies the real pages' field ids and behaviour from the portal notes). The same flow code runs in both.

## New dependencies

| Package | Used by | Why |
|---|---|---|
| `playwright-core` (dev only) | automation tests | Drives Chromium against the fake portal in tests. Not shipped in the app. |

Nothing new in the app itself: Electron already provides the browser window and control channel.

## Where each piece lives

```
packages/contracts/src/features/gazette-name-change/
  submission.ts   Batch {id, name, createdBy, createdAt, applicantIds}; PortalApplication
                  {applicationId, districtId, serviceId, submittedAt, submittedBy};
                  SubmissionEvent: started | created {applicationId, districtId} |
                  submitted | failed {reason, action, fromStage, afterCreate} | resumed;
                  new FixActions: retry_submission, choose_location, check_portal
  portalAccount.ts  PortalAccount {salutation, dateOfBirth, gender, email}   (Settings, Owner)
  progress.ts     SubmissionStep (open_form, fill, preview, create, read_id, upload, summary),
                  RunProgress {index, total, applicantId, step, paused?}      (desktop only)

packages/core/src/features/gazette-name-change/submission/          (pure)
  fields.ts       applicant details + PortalAccount → the portal's field values (ids from the
                  portal notes); category Open; mobile, name never touched           (AC 6)
  liveLists.ts    saved value vs live list: exact / case-and-space match / mismatch with the
                  current options and the Needs fix reason                            (AC 1, 7)
  resume.ts       per applicant, from its last recorded step: start again | continue by ID |
                  ask (creating click recorded, no ID) — never "create again"         (AC 3, 8)
  outcomes.ts     each failure → stage, reason, action (the spec's table)            (AC 8)
  ready.ts        "district, taluka, village needed before submitting"; Submit enabled only
                  when every selected applicant has all three                         (AC 6)
  batches.ts      (exists) batch names                                               (AC 2)

packages/automation/src/features/gazette-name-change/
  PortalPage.ts   the interface above (no Playwright or Electron types)
  session.ts      status: logged in / not / unreachable, by opening a page only a logged-in
                  session can see; hand-off to service 2239 in the same tab          (AC 4, 5)
  submitOne.ts    steps 1–6 of the spec for one applicant, reporting each step through a callback
                  before and after it runs; reads the ID from the upload page's hidden field;
                  checks the summary's ID and fee                                    (AC 6, 8, 10)
  reopen.ts       recovery route by application ID (Retry after create, Open on portal) (AC 8, 12)
  readLists.ts    live district/taluka/village reads (FillDropDownList) for filling and Refresh lists
  run.ts          one-at-a-time runner: pause on expired login, Stop that never cuts between the
                  creating click and saving the ID, continue after restart          (AC 9, 10)
  test/fakePortal/  Express app: login page (fake CAPTCHA, typed in tests), hand-off with a token
                  that changes per login, gate page with confirm(), form with the same ids and
                  rules, preview + second click, upload page with hidden ApplicationID, summary,
                  recovery route, history; switches to make each step fail or the login expire
  test/playwrightPage.ts   PortalPage on Playwright (tests only)

apps/backend
  POST /batches {applicantIds}            needs applicants.submit; names the batch; adds them
  GET  /batches                           newest first with counts
  POST /applicants/:id/submission-events  started / created / submitted / failed / resumed;
                                          "created" with a different ID than already saved → 409;
                                          stage changes follow core outcomes            (AC 13)
  PUT  /applicants/:id/location           district/taluka/village from the confirmation
  GET/PUT /settings/portal-account        read: signed in; write: Owner only            (AC 13)
packages/api-client   the same on HttpApiClient and MockApiClient; shared suites extended (AC 13)

packages/ui/src/
  app/PortalStrip.tsx          Not logged in → Log in; Logged in (account) → Open portal, Log out;
                               Checking…; Can't reach; while running: "Submitting 3 of 8 · NAME ·
                               step" + Watch/Hide + Stop; paused: Log in to continue      (AC 4, 9)
  features/gazette-name-change/dashboard/SubmitDialog.tsx
                               list, inline pickers for missing locations, Submit disabled
                               until complete, blocked while not logged in              (AC 6)
  features/gazette-name-change/dashboard/  batch selector wired to GET /batches; Needs fix actions:
                               Retry, Choose village, Check portal + Enter application ID /
                               Not created, retry; What happened (step log + screenshot);
                               Submitted rows: application ID + Open on portal         (AC 8, 12)
  settings/PortalAccountPage.tsx   Owner edits; others read-only; Refresh lists (desktop)
  (all desktop parts through a `portal` adapter the host passes in, like `documents` in 0004)

apps/desktop/src/main/
  portalWindow.ts   one hidden window, its own persistent browser partition (login survives
                    restarts; nothing sent to our server), background throttling off; Watch/Hide;
                    the visible login window is the same window shown
  electronPage.ts   PortalPage on webContents.debugger: DOM fill/click, file inputs set directly
                    (no file picker), confirm() answered, waits, screenshots      (AC 4–12 in app)
  submissions.ts    runs @bc/automation run.ts with the prepared files from 0004, reports events
                    to the server, writes the step journal                     (AC 9, 10, 11)
  journal.ts        per-applicant step log + failure screenshots in the app's data folder;
                    removed after 30 days; read by "What happened"
  locationsStore.ts the app's own copy of the lists, updated by every live read; Refresh lists;
                    applicants using a value that disappeared → Needs fix          (AC 7)
  index.ts / bridge.ts / preload.ts   new IPC calls for all of the above
  --portal-test     CI mode: runs a batch of 3 against the fake portal inside the packaged app
                    and exits 0 only if all reach the summary                      (AC 6 in Electron)
```

## Order of work (red → green → refactor)

1. **Contracts** for batches, submission events, portal account, run progress, new fix actions.
2. **Core rules**, test-first (AC 1–3, 6, 8): fields, live-list matching, resume, outcomes, ready.
3. **Backend, sample client and shared suites**, test-first (AC 13): batches, submission events with
   the duplicate-ID guard, location update, portal account settings.
4. **Fake portal**, built from the portal notes, with its own small tests so it behaves like the real one.
5. **Automation flows on Playwright + fake portal**, test-first (AC 4–12): session and hand-off, one
   applicant, every failure in the spec's table, pause/resume, Stop, restart, reopen, live lists.
6. **Electron `PortalPage`** and portal window; the same flow tests re-run through it in CI
   (`--portal-test` on Mac and Windows).
7. **Screens in ui**, test-first: strip, Submit dialog with pickers, Settings → Portal account, Needs fix
   actions, What happened, batch selector, Open on portal.
8. **Desktop wiring**: submissions runner, journal, locations store, IPC.
9. **Visual review** of the new screens (desktop app against the trial backend and the fake portal).
10. **PR**, CI green on both operating systems.
11. **Fill Settings → Portal account** with the details you gave (after deploy, through the page).
12. **Hands-on on your Mac** *(with you)*: log in to Aaple Sarkar in the app, see Logged in, submit the
    dummy applicant, check it on the portal, see it reach Submitted with the right ID (AC 14). This is
    also where the real portal's pages are compared with the fake one; any difference is fixed in both.

## Risks

- **The fake portal is my copy of the real one.** It is built from the dry-run notes of 11 Dec; the real
  pages may differ in details (a hidden field, a timing). Every selector lives in one file per page, and
  step 12 is where differences show up. Fixes are small but may need a second build.
- **How to tell "logged in" reliably** isn't in the notes yet. First choice: the hand-off call
  (`/en/Department/CallService`) answers with a gazette URL only for a logged-in session. Confirmed on
  the real portal in step 12; the check sits behind one function so it's easy to change.
- **Hidden windows**: Chromium slows timers in hidden windows; turned off for this window. If the portal
  still behaves differently while hidden, Watch is the fallback and the run continues visibly.
- **A dummy application stays on your portal account** as Payment Pending; the portal can't delete it.
- **Portal changes without notice** (government site): a changed page stops that applicant with "Portal
  filling stopped" and a screenshot; nothing is guessed, nothing is created twice.
