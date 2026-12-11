# Architecture

## Overview

| Part | Tech | Runs where | Responsibility |
|---|---|---|---|
| Website (`apps/web`) | React + Vite, TypeScript | Browser; static files on Vercel | Login, enter applicant details, generate/download application forms, review statuses |
| Desktop app (`apps/desktop`) | Electron, TypeScript | Operator's Windows/Mac computer | Everything the website does, plus local document folders and running portal automation |
| Backend (`apps/backend`) | Node.js, Express 5, Mongoose, TypeScript | Vercel function (`api/index.js`); also runs as a normal server | REST API: users, applicants, statuses. **No files.** |
| Database | MongoDB (Atlas, free tier) | Hosted by MongoDB, Mumbai | Applicant details and statuses |
| Automation (`packages/automation`) | Playwright | Inside the desktop app | Fill portal forms, upload documents, reach payment |

## Key decisions

- **Documents never leave the operator's computer.** Signed scans and ID proofs live in a local
  folder per applicant, linked from the desktop app. The backend stores details and statuses only
  (a few KB per applicant). Reason: free hosting has no persistent disk, and the files are sensitive.
- **Automation runs locally, never on the server.** The portal session (login + CAPTCHA) belongs to
  the operator's browser; the operator scans the payment QR.
- **Form PDFs are generated client-side** (browser or desktop) by `@bc/core`, never on the server.
- **MongoDB Atlas**, like FootieVerse; free tier, separate from the hosting.
- **Hosting: Vercel Hobby** while this is a proof of concept with no revenue (spec 0003). Render's free
  hours in this workspace are already used by FootieVerse. Hobby is for non-commercial use only: before
  paid customer work, move to Vercel Pro or a paid Render service.
- **Keep-alive**: not needed on Vercel (the function starts in about a second). When the backend runs as
  a long-lived server (`server.js`), it calls its own `/api/health` every 12 minutes, like FootieVerse.
- **Single repo, loosely coupled.** See [decoupling.md](decoupling.md).
- **Users**: a few staff accounts, signed in with Google (only accounts we've added get in), then a
  30-day sign-in of our own (cookie on the website, token in the desktop app). Roles and permissions
  (RBAC) are defined in `@bc/core` and checked on every request (spec 0003). `MONGODB_URI`,
  `JWT_SECRET`, `PUBLIC_URL`, `GOOGLE_CLIENT_ID` and `OWNER_EMAIL` are required; the backend refuses to start without them.

## Releases

- Website and backend deploy from this repo to one Vercel project (`vercel.json`); an ignore command keeps
  unrelated changes (desktop, automation, docs) from deploying.
- GitHub Actions builds the desktop app on Windows and macOS runners from the same code.
- Unsigned builds show an "unknown developer" / SmartScreen warning on first launch. Code signing
  (Apple Developer account, Windows certificate) is a later decision.
