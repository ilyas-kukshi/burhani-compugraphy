# Spec 0003: Backend, sign-in and going live

Status: **draft** (2026-12-11)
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
  `MONGODB_URI`, `JWT_SECRET` and `PUBLIC_URL` (used by the keep-alive). No fallback values.
- The **sample data stays** for development and tests: the website uses it when run locally with
  `npm run dev:sample`, and the live site never shows it.

## Users and sign-in

- **A few staff accounts**, all with the same access: everyone sees and edits every applicant. No
  roles for now.
- **No self sign-up.** Accounts are added by a command run on your computer against the live
  database: `npm run users:add` asks for a name, an email and a password (at least 10 characters).
  The same command can reset a password or turn an account off.
- **Sign in with email and password.** Passwords are stored only as bcrypt hashes.
- **Staying signed in:** a sign-in lasts 30 days on that browser, then asks again. **Sign out** ends
  it at once. Turning an account off ends its sign-ins at their next request.
- **Wrong password:** "Email or password is incorrect." (never saying which). After 5 wrong tries for
  one email within 15 minutes: "Too many tries. Wait 15 minutes and try again."
- The desktop app (spec 0004) signs in to the same backend with the same accounts, using a token
  instead of a cookie. The backend accepts both from this spec on.

## What the backend stores and does

- **Applicants**: everything in `Applicant` (contracts), plus who created it and who last changed it,
  and when. The rules are the ones already in `@bc/core` and used by the sample data today:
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
│  Email     [                         ]   │
│  Password  [                         ]   │
│            [ Sign in ]                   │
│                                          │
│  Accounts are added by the owner.        │
└──────────────────────────────────────────┘
```

**Signed in:** the side bar (or the top bar on a phone) shows the person's name and **Sign out**.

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
2. You paste `MONGODB_URI`, `JWT_SECRET` (I give you a command that generates one) and `PUBLIC_URL`
   into Render's environment settings. They never go in the repo.
3. You run `npm run users:add` for each person.
4. Render then redeploys on every merge to `main` that touches the website, backend or shared
   packages.

## Acceptance criteria (each becomes a test first)

Backend (API tests against a real MongoDB):
1. Starts only with `MONGODB_URI`, `JWT_SECRET` and `PUBLIC_URL` set; `/api/health` answers without
   sign-in.
2. Every other `/api` call without a valid sign-in (cookie or token) answers 401; a turned-off
   account's sign-in stops working.
3. Sign-in: correct details succeed; wrong ones give the same message for unknown email and wrong
   password; the sixth wrong try within 15 minutes is refused.
4. The applicant endpoints behave exactly like the sample-data client: **one shared test suite runs
   against both** (create, list, get, update, form generated, validation errors, stage rules).
5. Saving over a newer version is refused with the conflict message; saving the latest version works.
6. Created/changed by and when are recorded and returned.
7. No endpoint accepts a file.
8. `users:add` creates, resets and turns off accounts; passwords are stored only as hashes.

Website:
9. Not signed in → sign-in screen; after signing in, the page you asked for opens.
10. Sign out returns to the sign-in screen and the previous pages no longer load.
11. Waking and unreachable server show the messages above, and Try again works.
12. A save conflict shows the conflict message and keeps what was typed.
13. The applicant page shows who last changed it and when.

Deployment:
14. The production build serves the website and the API from one service; unknown `/api` paths give
    404 as JSON, and other unknown paths open the website.
15. The keep-alive job calls `PUBLIC_URL/api/health` every 12 minutes.

## Out of scope

- Roles and permissions, inviting users by email, "forgot password" emails: later, if needed.
- A custom domain: Render's own address for now; a domain can be added any time.
- Backups beyond Atlas's own: later.
- The desktop app, documents and folder links (spec 0004), automation and batches (spec 0005),
  payment and receipts (spec 0006).

## Questions

1. **Address**: is `burhani-compugraphy.onrender.com` fine for now (if that name is free on Render)?
2. **Sign-in length**: 30 days on a browser, then sign in again. Shorter, e.g. 7 days?
3. **Who's first**: whose accounts should I prepare the command for (names and emails)? You can also
   add them yourself later with the same command.
