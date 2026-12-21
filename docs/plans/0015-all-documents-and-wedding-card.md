# Plan 0015: Every uploaded document in the checklist; wedding card; optional signature check

Spec: `docs/specs/0015-all-documents-and-wedding-card.md` (approved 21 Dec 2026, plan, build and merge
pre-approved). Tests first at each step.

## 1. Wedding card file names (core `documents/slots.ts`)

- New flexible document `"wedding"`, spellings `wc`, `wedding`, `wedding-card`, `card`, not allowed in a group.
- `readFileNames`: after reading the folder, the wedding card goes into `legal:marriage-certificate` if no other
  file fills it, else `legal:affidavit` if free, else each file is reported "<file> isn't needed: the marriage
  certificate and affidavit are already there. Remove it."
- Page numbers work as for every document (`wc-1`, `wc-2`).
- `weddingCardIn(files)`: true when a slot's files are a wedding card (for the row label).
- Tests: each spelling, each placement, the report, pages.

## 2. Checks (core `documents/checks.ts`)

- New rows for each filled `age_proof:*` and `legal:*` slot, status ok, id = the slot id, label from the slot
  ("Affidavit", "Marriage certificate", "Age proof (birth certificate)"), between address proof and the
  application form.
- `DocumentCheck.optional`: true on signature rows. `total`, `checked` and `complete` leave optional rows out.
- `middle_name_without_affidavit` passes with `legal:affidavit` or `legal:marriage-certificate`; new message.
  Fingerprint unchanged, so earlier confirmations still count.
- Tests: rows and order, signatures don't block, readiness reaches Ready to submit with unsigned boxes, the
  middle-name rule.

## 3. Documents page (ui `DocumentsPage.tsx`)

- Legal and age-proof rows show their files and View like other rows; a wedding-card slot is labelled
  "Wedding card (uploaded as Marriage certificate)" or "(uploaded as Affidavit)".
- Signature rows under a "Signatures (optional)" heading; the summary counts only required rows.
- Hint adds `wc`.
- Tests: rows listed, wedding card label, signatures optional, summary.

## 4. Docs, check, merge, release

- `docs/backlog.md` with the two on-hold items; spec status approved.
- `npm run check` (types, tests, boundaries), PR, CI, merge; the desktop release follows from main.
