# Spec 0003: Backend, sign-in and going live

Status: **approved** (2026-12-11, revision 3)
Workflow: spec → plan → build (tests first)
Depends on: specs 0001 (dashboard) and 0002 (new applicant). Architecture: `docs/architecture.md`.

## Purpose

Replace the website's sample data with real, shared data, so the few people at Burhani Compugraphy
can sign in from any browser and work on the same applicants. Put the website and its backend live
on Render's free tier, with the data in MongoDB Atlas (free tier). After this spec the website is
usable for real work: entering applicants, generating forms and tracking the Preparing stage.
Documents, the desktop app and the portal automation come later (specs 0004–0006).

## What runs where

- **One Render web service** serves both the API (`/api/...`) and the website (every other path), from
  one address such as `https://burhani-compugraphy.onrender.com`.
  - One address means sign-in can use a secure cookie, with no cross-site setup.
  - One service means one keep-alive job keeps both awake.
- **MongoDB Atlas, free tier**, holds users and applicants. Nothing else is stored: no documents, no
  generated forms (forms are made in the browser, as in spec 0002).
- **Keep-alive**, as in FootieVerse: a job inside the service calls its own public `/api/health` every
  12 minutes, so the free service doesn't go to sleep (it sleeps after 15 idle minutes; waking takes
  about a minute).
- **Configuration comes from the environment**; the service refuses to start without
  `MONGODB_URI`, `JWT_SECRET`, `PUBLIC_URL` (used by the keep-alive), `GOOGLE_CLIENT_ID` and
  `OWNER_EMAIL` (see *The first Owner*).
  No fallback values.
- The **sample data stays** for development and tests: the website uses it when run locally with
  `npm run dev:sample`, and the live site never shows it.

## Signing in with Google

- **Sign in with Google only.** There are no passwords to store, reset or leak; Google handles the
  password and two-step verification.
- **Only people who've been added can get in.** Signing in proves who someone is; access comes from
  being on our list. A Google account that isn't on it sees: "This Google account (name@gmail.com)
  doesn't have access. Ask the owner to add it." Any Google account works, Gmail or Workspace.
- **Adding people:** in the website, on the **People** page (below). No command line.
- **Staying signed in:** after Google confirms who it is, our backend starts its own sign-in, which
  lasts **30 days** on that browser, then asks again. **Sign out** ends it at once. Turning an account
  off, or changing its role, takes effect at its next request.
- The desktop app (spec 0004) signs in with the same Google accounts through the computer's browser,
  and gets a token instead of a cookie. The backend accepts both from this spec on.

## Roles and permissions (RBAC)

Built in from the start, so giving an agent or a customer their own account later means adding a role,
not changing every screen and endpoint.

- **Permissions** are named actions, defined once in `@bc/core` and checked by the backend on every
  request. The website hides or disables what a role can't do, using the same list.

  | Permission | Means |
  |---|---|
  | `applicants.view` | See applicants and their details |
  | `applicants.create` | Add applicants |
  | `applicants.edit` | Change details |
  | `applicants.generateForm` | Generate the application form |
  | `applicants.submit` | Send to the portal (spec 0005) |
  | `applicants.pay` | Pay and record receipts (spec 0006) |
  | `users.manage` | Add people, change roles, turn accounts off |

- **Scope:** each permission is granted for **all** applicants, or only for the applicants **the person
  added themselves** (their own). An agent would get "own"; staff get "all".
- **Roles** are named sets of permissions with their scope. This spec ships two:

  | Role | Gets |
  |---|---|
  | **Owner** | Everything, on all applicants, including `users.manage` |
  | **Staff** | Everything on all applicants, except `users.manage` |

- **Adding a role later** (for example *Agent*: view, create, edit and generate form on their own
  applicants only; or *Customer*: view their own) is a few lines in `@bc/core` plus tests. No endpoint
  or screen changes, because they already ask "may this person do X to this applicant?".
- **Refused actions:** the backend answers 403 with "You don't have access to do this."; an applicant
  outside someone's scope answers 404, so its existence isn't revealed.
- **Each person has exactly one role.**

## The first Owner

Someone has to be able to sign in before anyone can be added. The Google account in the `OWNER_EMAIL`
setting is always allowed in as **Owner**: the first time it signs in, its account is created with your
Google name. It can't be turned off or lose the Owner role from the website, so the business can never
be locked out. Changing who that is means changing the setting in Vercel.

## People page

Visible only with `users.manage` (Owner). Reached from the side bar: **People**.

```
People                                                     [ Add person ]
┌───────────────────────────────────────────────────────────────────────┐
│ Ilyas Kukshiwala   ilyas@gmail.com    Owner   Active   Signed in today │
│ Huzaifa            huzaifa@gmail.com  Staff   Active   Signed in 9 Dec │
│ Murtuza            murtuza@gmail.com  Staff   Not yet signed in        │
│ Old agent          agent@gmail.com    Staff   Turned off   [Turn on]   │
└───────────────────────────────────────────────────────────────────────┘
```

- **Add person:** email (required, a valid address, not already added) and role. The name fills in
  from Google at their first sign-in; until then the list shows the email and "Not yet signed in".
  Saved: "Added huzaifa@gmail.com. They can sign in with Google now."
- **Each row:** change **Role** (a list of the roles), **Turn off** / **Turn on**. Turning off asks
  first: "Turn off Huzaifa? They'll be signed out and can't sign in until turned on again." Their
  applicants stay as they are.
- **Rules:** nobody can change their own role or turn themselves off, and there must always be at least
  one active Owner, so the last Owner can't be changed or turned off. The `OWNER_EMAIL` account is shown
  with "Set in Vercel" instead of these controls.
- People are never deleted, only turned off, so "added by" and "changed by" keep their names.

## What the backend stores and does

- **Applicants**: everything in `Applicant` (contracts), plus who created it (which decides "own" for
  scoped roles) and who last changed it, and when. The rules are the ones already in `@bc/core` and used by the sample data today:
  validation and normalising, new applicants start in Preparing, the edit rules for stages, the form
  fingerprint, duplicate warnings. The backend checks them again; it never trusts the browser.
- **Batches**: the list stays empty until submission exists (spec 0005).
- **Two people editing the same applicant:** each saved version is numbered. Saving changes made to an
  older version is refused with "Someone else changed this applicant while you were editing. Reload
  to see their changes, then make yours again." Nothing is merged silently.
- **The website** shows "Last changed by Ilyas, 11 Dec, 14:42" on the applicant page.
- **IDs** are the database's own; applicant URLs (`#/applicants/<id>`) work as today.

## Screens

**Sign in** (shown for any page when not signed in, and returns to that page afterwards):

```
┌──────────────────────────────────────────┐
│  Burhani Compugraphy                     │
│                                          │
│  Sign in                                 │
│  [ G  Sign in with Google ]              │
│                                          │
│  Only people added by the owner can      │
│  sign in.                                │
└──────────────────────────────────────────┘
```

**Signed in:** the side bar (or the top bar on a phone) shows the person's name, their role and
**Sign out**, and **People** for the Owner. Buttons for actions their role doesn't allow are not shown (for example, no
*New applicant* for a view-only role).

**While the server is waking** (first visit after it slept, about a minute): "Starting up, this takes
about a minute…" instead of an error. If it still can't be reached: "Can't reach the server. Check
your connection and try again." with **Try again**.

**Portal status** ("Logged in to Aaple Sarkar") stays a desktop-app item and isn't shown on the
website.

## States and errors

- Every list and page shows "Loading…" while it loads, and keeps what was typed when a save fails
  (as in spec 0002).
- A sign-in that has expired while working: saving shows the sign-in screen; after signing in, the
  save is retried with what was typed.
- The server returns a message per field when details are invalid, using the same messages the page
  already shows, so nothing new appears to the user.

## Going live (one-time, with you)

1. You create the free MongoDB Atlas cluster and the free Render web service, and connect Render to
   this GitHub repo. I give you the exact settings (a `render.yaml` in the repo does most of it).
2. You create a Google sign-in client in Google Cloud Console (free; step-by-step given), allowing
   `https://burhani-compugraphy.onrender.com` and `http://localhost:5173`.
3. You paste `MONGODB_URI`, `JWT_SECRET` (I give you a command that generates one), `PUBLIC_URL`,
   `GOOGLE_CLIENT_ID` and `OWNER_EMAIL` (your Google email) into Render's environment settings. The
   secrets never go in the repo.
4. You sign in with Google as Owner and add everyone else on the People page.
5. Render then redeploys on every merge to `main` that touches the website, backend or shared
   packages.

## Acceptance criteria (each becomes a test first)

Permissions (`@bc/core`, pure):
1. Owner may do everything on every applicant; Staff everything except `users.manage`.
2. A role with "own" scope may act only on applicants it created, and may not see others'.
3. Every permission used by an endpoint or a screen exists in the list (no free-typed names).

Backend (API tests against a real MongoDB):
4. Starts only with `MONGODB_URI`, `JWT_SECRET`, `PUBLIC_URL`, `GOOGLE_CLIENT_ID` and `OWNER_EMAIL` set;
   `/api/health` answers without sign-in.
5. Google sign-in: a valid Google token for an added, active account starts a 30-day sign-in; an
   invalid token, one for another app, an unverified email, or an account that isn't added or is turned
   off, is refused with the right message. (Google's check is replaced by a test double in tests.)
6. Every other `/api` call without a valid sign-in (cookie or token) answers 401; a turned-off account,
   or a changed role, takes effect on its next request.
7. Each endpoint checks its permission: 403 when the role lacks it, 404 for an applicant outside the
   person's scope, and lists contain only applicants in scope.
8. The applicant endpoints behave exactly like the sample-data client: **one shared test suite runs
   against both** (create, list, get, update, form generated, validation errors, stage rules).
9. Saving over a newer version is refused with the conflict message; saving the latest version works.
10. Created/changed by and when are recorded and returned.
11. No endpoint accepts a file.
12. People: the `OWNER_EMAIL` account signs in as Owner on its first sign-in and can't be turned off or
    lose Owner. Adding, changing roles and turning off/on work for `users.manage` only; duplicates and
    invalid emails are refused; nobody can change themselves; the last active Owner can't be changed.

Website:
13. Not signed in → sign-in screen; after signing in with Google, the page you asked for opens. A
    Google account that isn't added sees the no-access message with its email.
14. Sign out returns to the sign-in screen and the previous pages no longer load.
15. Actions the role doesn't allow are not shown.
16. Waking and unreachable server show the messages above, and Try again works.
17. A save conflict shows the conflict message and keeps what was typed.
18. The applicant page shows who last changed it and when.
19. People page: listed with role, status and last sign-in; Add person, change role, Turn off (after
    confirming) and Turn on; the rules above shown as disabled controls with the reason; hidden for
    roles without `users.manage`.

Deployment:
20. The production build serves the website and the API from one service; unknown `/api` paths give
    404 as JSON, and other unknown paths open the website.
21. The keep-alive job calls `PUBLIC_URL/api/health` every 12 minutes.

## Out of scope

- More roles (Agent, Customer): added when needed, as described above.
- Email invitations and other sign-in methods (password, phone OTP): later, if needed.
- A custom domain: Render's own address for now; a domain can be added any time.
- Backups beyond Atlas's own: later.
- The desktop app, documents and folder links (spec 0004), automation and batches (spec 0005),
  payment and receipts (spec 0006).

## Order of work

People and roles come first, then sign-in: the user records, roles and the `OWNER_EMAIL` rule are built
and tested before Google sign-in uses them, and the People page comes right after sign-in (it needs a
signed-in Owner). The plan sets the exact steps.

## Decided

- **Hosting changed to Vercel Hobby** (2026-12-11, after approval): the Render workspace's free hours are
  already used by FootieVerse's API. The website is served as static files and the API as one Vercel
  function, still from one address, so sign-in still uses a same-site cookie. No keep-alive is needed
  there (AC 21 applies when the backend runs as a long-lived server). This is a proof of concept with no
  revenue; Vercel Hobby is for non-commercial use, so it moves to a paid plan before paid customer work.

- Address: `burhani-compugraphy.onrender.com` (if the name is free on Render).
- Sign-in lasts 30 days on a browser.
- Google sign-in only; RBAC with Owner and Staff from the start.
- People are added and managed in the website (People page); the first Owner comes from `OWNER_EMAIL`.
