# Spec 0015: Every uploaded document in the checklist; wedding card; optional signature check

Status: **approved** (2026-12-21)
Workflow: spec → plan → build (tests first)
Changes: spec 0004 (document checks, signature check), spec 0008 (file names).

## Every document in the checklist

Today the documents page has rows only for the photo, photo proof, address proof, application form and
signatures. Legal documents (affidavit, marriage certificate, leaving or birth certificate) and age proof
are uploaded but never listed.

- **Every file that will be uploaded has a row**, with ✓, its file names and **View**, in the order the
  portal takes them: photo, photo proof, address proof, age proof, legal documents, application form.
  - "Affidavit: aff.jpg ✓"
  - "Marriage certificate: mc-1.jpg, mc-2.jpg ✓"
  - "Age proof (birth certificate): bc.jpg ✓"
- These rows only show what's there. They aren't new requirements: when there's no legal document or
  no age proof for a minor, the existing warnings say so, as now.
- Files the app doesn't recognise, and slots with problems, are listed as problems, as now.
- So what the page lists is exactly what Submit uploads.

## Wedding card

- New file names: `wc`, `wedding`, `wedding-card`, `card` (any case; `-1`, `-2` for pages, as for every
  document).
- The portal has no wedding card option. The wedding card goes in a legal document place that's free:
  1. **Marriage certificate**, if no marriage certificate file is in the folder;
  2. otherwise **Affidavit**, if no affidavit file is in the folder;
  3. if both are already there, the wedding card isn't uploaded and is reported: "wc.jpg isn't needed:
     the marriage certificate and affidavit are already there. Remove it."
- Its row says where it goes: "Wedding card (uploaded as Marriage certificate): wc.jpg ✓".
- The "Name each file…" hint adds `wc`: "…aff, mc, wc."

## Middle-name check

- The check "the middle name changes, but there's no affidavit" now passes when the folder has an
  **affidavit, a marriage certificate or a wedding card**. No confirmation needed then.
- When none is there, the warning reads: "The middle name changes (X → Y), but there's no affidavit,
  marriage certificate or wedding card." It's confirmed as before.
- An earlier confirmation of this warning still counts as long as the names haven't changed.

## Signature check: optional for now

The signature check rarely recognises signatures on real forms, so it no longer holds an applicant back.
Making it reliable is in the backlog (`docs/backlog.md`).

- The signature rows stay on the documents page with what the check found (✓ signed, ✕ missing, ? unclear,
  "Not checked yet"), shown under the heading **Signatures (optional)**. **Check signatures** still opens the
  boxes, and marking a box Signed or Not signed still works.
- They **don't count** towards "N of M checked" and they don't stop an applicant reaching Ready to submit.
  An applicant whose only open items are signatures shows "Everything's in order".
- Nothing else changes: missing documents, file problems and warnings still have to be fixed or confirmed.

## Who

- Everyone who can see the documents page sees the full list. Nothing changes on the server: it still
  only learns which upload places are filled, never file names.

## Not in this spec

- Resubmitting DGPS-rejected applications (on hold; it becomes a later spec).
- Checking what's inside a document (whether a wedding card really is one).

## Examples

- `photo, pp-pan, ap-eb, aff, form` → rows: Photo, Photo proof, Address proof, Affidavit, Application form,
  signatures.
- `wc.jpg` alone → uploaded as Marriage certificate; middle-name change needs no confirmation.
- `mc.jpg` + `wc.jpg` → marriage certificate as Marriage certificate, wedding card as Affidavit.
- `mc.jpg` + `aff.jpg` + `wc.jpg` → wc.jpg reported as not needed.
- `aff-1.jpg`, `aff-2.jpg` → "Affidavit: aff-1.jpg, aff-2.jpg ✓".
