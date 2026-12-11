# Burhani Compugraphy

Automation platform for Burhani Compugraphy. The first feature automates **Maharashtra Gazette
"Change in Name" applications** on Aaple Sarkar: enter applicant details, generate the application
form, run the portal filling and document uploads in batches, then review, edit and pay each
application. More automations will be added as separate features.

> Status: project skeleton only. No feature code yet.

## Layout

```
apps/
  backend/      Express 5 + MongoDB REST API (Render). Details and statuses only, no files.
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
```

## Getting started

Requires Node 22 (`.nvmrc`).

```bash
npm install
npm run check        # dependency-boundary check + TypeScript build of all workspaces
```

## Ground rules

- **No applicant data or documents in the repo or on the server.** Documents stay in local folders on
  the operator's computer.
- **No secrets in the repo.** Each app has a `.env.example`; real values go in `.env` (git-ignored) or
  the Render dashboard.
- **Automation never enters passwords, solves CAPTCHAs or completes payments.** The operator does those.
- Keep parts decoupled. `npm run check:boundaries` must pass (see [docs/decoupling.md](docs/decoupling.md)).
