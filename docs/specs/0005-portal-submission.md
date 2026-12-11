# Spec 0005: Aaple Sarkar login, submitting to the portal, batches

Status: **draft, questions answered** (2026-12-12)
Workflow: spec → plan → build (tests first)
Depends on: specs 0001–0004. Portal facts: `docs/portals/gazette-name-change.md` (flow, field ids,
upload slots, recovery route). Applicant/account split and location rules: spec 0002.

## Purpose

Take applicants that are **Ready to submit** and put them on the portal from the desktop app: fill the
form, upload the prepared documents, save the application ID, and leave each one at the portal's
payment summary, unpaid. The applicant moves to **Submitted**. Paying is spec 0006.

The operator logs in to Aaple Sarkar themselves. The app never types a password and never solves a
CAPTCHA.

## Logging in to Aaple Sarkar

- The desktop app has a **portal window**: a normal browser window inside the app, opened from the
  status strip. The operator logs in there (username, password, CAPTCHA, district) exactly as on the
  website.
- The login is kept by the app between restarts for as long as the portal keeps it (the portal decides
  when it expires). **Log out** in the strip ends it.
- **Status strip** (desktop only, at the top of the dashboard), always one of:
  - **Not logged in to Aaple Sarkar** → **Log in** (opens the portal window)
  - **Logged in to Aaple Sarkar** (with the account name the portal shows) → Open portal · Log out
  - **Checking…** while the app confirms the login (on start, every few minutes, and before every
    submission)
- The app decides "logged in" by asking the portal, not by guessing: it opens a page that only a
  logged-in session can see. If the portal is unreachable: "Can't reach Aaple Sarkar" → Try again.
- After login the app does the **hand-off to the gazette site** itself (service 2239, same tab), so the
  operator never has to click through the department menus. The hand-off is redone after every login.

## Account holder details

On the portal the applicant details are always the account holder's (spec 0002). These are entered
once by an Owner in **Settings → Portal account**: salutation, date of birth, gender, email. (Name and
mobile come from the portal login and aren't asked.) Submitting is blocked until they're filled:
"Add the portal account details in Settings first."

## Submitting

Starting a submission (dashboard, desktop, needs `applicants.submit`):
1. Tick applicants in Ready to submit → **Submit to portal (n)**.
2. The confirmation lists them. It can't be confirmed while not logged in (offers **Log in** instead).
   **Missing district / taluka / village:** they stay optional while preparing (spec 0002), but the
   confirmation lists every selected applicant without them, each with the three pickers inline
   (same lists and type-to-search as the details form). **Submit** stays disabled until they're all
   chosen; the choices are saved to the applicant. Nothing is ever guessed or defaulted. The
   applicant's row also shows "District, taluka, village needed before submitting" while preparing.
3. Confirming creates a **batch** (named as in spec 0001: `Batch 12 Dec`, then `Batch 12 Dec (2)`) and
   starts. The strip shows **Submitting 3 of 8 · ANITA SURESH PATIL · Uploading documents** with **Stop**.

For each applicant, **one at a time**, **in the background**: the portal pages load in a hidden window
inside the app, so the operator keeps using the app (or anything else) meanwhile. The strip shows the
progress; **Watch** shows the window live (and asks not to click in it while it runs), **Hide** puts it
back. Only logging in needs the visible portal window (the CAPTCHA is typed by the operator):
1. Re-check the applicant is still Ready to submit and its documents folder still matches what was
   checked (files unchanged since the check). If not, it goes back to Preparing and is skipped.
2. Open the change-of-name form and fill it: account holder fields from Settings; category Open; the
   applicant's old and new names, reason, address and pincode; then district → taluka → village from the
   **live portal lists** (rules below). Tick the declaration.
3. Proceed, check the portal's preview shows what was filled, Proceed again. **The application is
   created at this click.**
4. Read the **application ID** from the upload page and save it to the server straight away, with
   the district and service (so it can always be reopened, see the recovery route in the portal notes).
5. Attach the prepared files to the right slots (photo, photo proof, address proof, legal document,
   age proof, application form) and submit the uploads.
6. Confirm the **payment summary** shows the same application ID and the ₹500 fee. Stop there.
7. The applicant moves to **Submitted**, in the batch, with its application ID.

**Stop** finishes the step in progress safely (never stops between step 3 and step 4), then stops.
Applicants not yet started stay in Ready to submit, outside the batch.

## When something goes wrong

The rule: **one applicant's problem never stops the others**, and **an application is never created
twice**.

| What happened | Result |
|---|---|
| Saved district/taluka/village not in the live list | Not submitted. Needs fix: "Village 'Airoli' is no longer in the portal's list for Thane" → **Choose village** (current options). Letter case and spacing differences are matched; nothing else is guessed. |
| A field rejected by the portal before creation (e.g. its own validation message) | Not submitted. Needs fix with the portal's message → Edit details. |
| A page didn't load, or something unexpected before the creating click | Not submitted. Needs fix: "Portal filling stopped: form didn't load" → **Retry** (starts again from the form). |
| Problem **after** the application ID was saved (uploads failed, summary didn't load) | Needs fix: "Created as 1234567, but documents weren't uploaded" → **Retry**, which reopens **that same application** through the recovery route and continues. Never a new one. |
| The creating click happened but no ID could be read | Needs fix: "May have been created on the portal; check before retrying" → **Check portal** (opens the portal's history) and **Enter application ID** or **Not created, retry**. The app never retries this one by itself. |
| Login expired during the batch | The batch **pauses**: "Log in to Aaple Sarkar to continue" → Log in. After login it carries on from the same applicant and step. |
| App closed or crashed mid-batch | On next start: "Submitting stopped at applicant 3 of 8" → **Continue** / **Stop here**. Each applicant resumes by the rules above (by its saved ID if it has one). |

Every portal step of every applicant is recorded (step, time, outcome, and a screenshot of the portal
window when a step fails), kept **on this computer** for 30 days, viewable from the Needs fix row
("What happened"). The server stores only the stage, reason, ID and batch.

## Location lists

As agreed in spec 0002, now implemented:
- Every live list the automation reads updates the app's saved copy on this computer. When a saved
  value disappears, applicants using it (in any stage before Submitted) move to Needs fix straight away.
- **Refresh lists** (Settings, desktop, needs the portal login, takes ~3 minutes) re-reads every
  district, taluka and village. Never run automatically.

## Batches

- The server keeps batches: name, created by, created at, and the applicants in it.
- The dashboard's batch selector (spec 0001) now lists them newest first with counts; choosing one
  scopes the stage tabs and list. An applicant joins a batch when its submission starts, and stays in it
  even if it ends in Needs fix (so the batch shows what went wrong).
- Retrying a Needs fix applicant keeps it in its batch.

## Submitted applicants

- Each row shows the application ID and **Open on portal** (desktop): reopens it through the recovery
  route in the portal window, pre-filled and editable, for review or correction before paying.
- **Pay** stays as "Payment comes next" until spec 0006.

## What the server stores (new)

Per applicant: portal application ID, district id, service id, submitted at/by, batch. Batches. The
Portal account details in Settings. **No portal passwords, cookies or session data**: the login lives
only in the desktop app on that computer.

## Acceptance criteria (each becomes a test first)

The automation is tested against a **fake portal** (a small local server reproducing the pages, field
ids, hand-off, preview/second-click, upload page, summary, recovery route and history from the portal
notes), so CI never touches the real portal.

Rules (`@bc/core`):
1. Live list matching: exact and case/space-only differences match; anything else is a mismatch with
   the right Needs fix reason and the current options.
2. Batch naming: first of the day `Batch 12 Dec`, then `(2)`, `(3)`.
3. Resume decision per applicant: no ID and not past the creating click → start again; ID saved →
   continue through recovery; creating click recorded without ID → ask, never retry.

Desktop and fake portal:
4. Submitting runs with the portal window hidden; Watch and Hide show and hide it without disturbing
   the run. Status strip: not logged in / logged in / expired / unreachable, detected from the portal.
5. Hand-off happens after login without the operator clicking through menus.
6. Missing district/taluka/village are asked for in the confirmation and saved; Submit stays disabled
   until all are chosen.
   A batch of 3 fills every field exactly (account holder from Settings, applicant from details),
   uploads every prepared file to the right slot, saves the IDs, ends on the summary, and moves all to
   Submitted in one batch.
7. A village missing from the live list sends that applicant to Needs fix; the others are submitted.
8. Each failure row in the table above ends in the stated stage, reason and action; in none of them is
   a second application created.
9. Login expiry pauses and resumes from the same step; a restart offers Continue.
10. Stop never stops between the creating click and saving the ID.
11. Files changed since the check send the applicant back to Preparing instead of submitting.
12. Open on portal reopens the saved application by ID.

Backend:
13. Batches and submission fields, with `applicants.submit` checked; Portal account settings with
    Owner-only edit; contract suites for the sample client and the backend.

With you (real portal):
14. Log in on your Mac, see Logged in, submit **one real applicant**, check it on the portal, and see it
    reach Submitted with the right ID.

## Out of scope

- Paying, receipts, the Paid stage (spec 0006).
- Several applicants in parallel (possible on the portal, see notes; later if one at a time is too slow).
- Other gazette services (religion, date of birth).
- Typing the password or solving the CAPTCHA for the operator.

## Decided

- **Account holder details** are stored on the server and edited by an Owner in Settings → Portal
  account (values given by the user; entered through Settings, not kept in the repo).
- **One applicant at a time**, running in the background, with Watch / Hide.
- **First real test** with the dummy applicant already in the app; a real applicant on Windows after.
