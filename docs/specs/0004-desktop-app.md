# Spec 0004: Desktop app, document folders and checks

Status: **draft** (2026-12-12)
Workflow: spec → plan → build (tests first)
Depends on: specs 0001–0003. Feature notes: `docs/features/gazette-name-change.md` (file names, slots,
rules). Portal facts: `docs/portals/gazette-name-change.md` (upload limits).

## Purpose

Give the operator a desktop app (Windows and Mac) that does everything the website does, plus what a
website can't: link each applicant's **documents folder on this computer**, read it, prepare the files
to the portal's limits, and check them against the rules, so that an applicant reaches **Ready to
submit** only when everything is in order. Documents never leave the computer; the server only learns
counts and decisions ("5 of 5 checked", "warning confirmed by Ilyas").

Running the portal (logging in to Aaple Sarkar, filling, uploading, submitting) is spec 0005. This spec
ends with applicants sitting in Ready to submit with prepared files.

## The app

- **Same screens as the website** (`@bc/ui`), with the desktop-only parts switched on: Link folder,
  See what's missing, Link folder again, Replace scan, and the submission checkboxes (which still say
  "Submitting comes next" until spec 0005).
- **Same backend and accounts** as the website (`https://burhani-compugraphy.vercel.app`), same roles.
- **Signing in:** "Sign in with Google" opens your normal browser on our website's sign-in page; after
  Google, the browser hands the sign-in back to the app and says "You're signed in. You can close this
  tab." The app keeps the sign-in in the computer's secure store (Keychain on Mac, Credential Manager
  on Windows) for 30 days. Sign out removes it. (This reuses the website's Google client; no second one.)
- **Installers:** a `.dmg` for Mac (Apple Silicon and Intel) and an `.exe` installer for Windows, built
  by GitHub Actions on every merge to `main` and attached to the workflow run for download.
  **Unsigned for now** (see Questions): the first open shows the system's "unidentified developer" /
  SmartScreen warning, with a one-time way past it described in the README.
- **Updates:** for now, install the new version over the old one. Automatic updates come later.

## Linking a folder

- **Link folder** on a Preparing applicant opens the system folder picker. One folder per applicant,
  chosen individually (no parent folder of all applicants, as agreed for spec 0001).
- The link (applicant → folder path) is kept **on this computer only**. The server is told "linked" and
  the counts, never the path or file names.
- **Another computer** sees "Linked on another computer" in the checklist and can link its own copy.
- **Folder moved or deleted:** the applicant goes to **Needs fix** with "Can't find the documents folder.
  Link it again." (fix action: Link folder again).
- The app **re-reads a linked folder** when it opens, when the applicant is opened, and when the folder
  changes (adding, renaming or removing a file updates the checklist within a few seconds).

## Reading the folder

File names decide the upload slot, as in `docs/features/gazette-name-change.md`:

| File name (any case; spaces, hyphens, underscores equivalent; `.jpg`, `.jpeg`, `.pdf`) | Slot |
|---|---|
| `photo` | Applicant photo |
| `photo-proof-{aadhaar, pan, driving-licence, election-card, passport}` | Photo proof |
| `address-proof-{aadhaar, electricity-bill, ration-card}` | Address proof |
| `legal-{affidavit, marriage-certificate, leaving-certificate, birth-certificate}` | Legal document |
| `age-proof-{birth-certificate, lc-bonafide}` | Age proof (minors) |
| `application-form` | Signed application form scan |

- **Multi-page documents:** `legal-affidavit-1.jpg`, `legal-affidavit-2.jpg` … are combined, in number
  order, into one PDF. Numbers must start at 1 with no gaps, else "Page 2 of the affidavit is missing."
- **Unknown names are flagged, never guessed:** "`IMG_2041.jpg` isn't a name the app knows. Rename it to
  the slot it's for (see the list)." Hidden and system files (`.DS_Store`, `Thumbs.db`) are ignored.
- **Two files for one slot** (e.g. `photo.jpg` and `photo.pdf`): "Two files for the photo. Keep one."

## Preparing the files

The originals are **never changed**. The app writes prepared copies to its own storage on this computer
(not into the folder), and re-prepares when an original changes.

- **Photo:** cropped to the portal's shape (160 × 210 px) from the centre, then saved as JPEG between
  5 and 20 KB (quality stepped down until it fits). Shown to the operator as it will be uploaded.
  A photo smaller than 160 px wide is flagged: "The photo is too small. Scan or photograph it again."
- **Documents:** JPGs larger than 1 MB are re-compressed (and scaled down if needed) to fit. Multi-page
  sets become one PDF ≤ 1 MB. A PDF over 1 MB that can't be shrunk is flagged: "This PDF is over the
  portal's 1 MB. Scan it again at a lower quality, or as JPG."
- **Unreadable files** (damaged, password-protected, not really a JPG/PDF): flagged with the reason.

## Checks

Each check is one line in "See what's missing", with what to do about it.

**Blocking** (the applicant can't become Ready to submit until fixed):
1. Exactly one photo, one photo proof, one address proof and one application-form scan.
2. Every file prepared within the portal's limits.
3. No unknown file names and no duplicate slots.
4. Signatures present on the application-form scan (below).

**Warnings that need confirming** (the operator may know something the rule doesn't; each must be
confirmed with a click, and the confirmation is recorded with who and when):
5. No legal document.
6. Applicant is a minor → an age proof (birth certificate or LC/bonafide) is expected.
7. Middle name (father's/husband's name) differs between old and new name → an affidavit is expected.
8. A confirmed warning stays confirmed unless the files or details it was about change.

Rules 6–7 come from the applicant's details; more rules are added the same way (a rule is a small
function in `@bc/core` plus tests).

**Signatures** (presence only; whose signature it is isn't checked, as agreed):
- The app finds the form on the scan (it may be slightly turned, shifted or scaled) by matching it to
  the official form, then looks for ink in the **old-name** and **new-name signature boxes**, and for a
  minor also the **guardian's** box.
- Each box: **signed**, **empty** (blocking: "The new-name signature is missing."), or **unclear**
  (when the scan can't be matched confidently or is too faint): shown cropped to the operator, who
  marks it "Signed" or "Not signed".
- The cropped boxes are always viewable, so the operator can double-check.

## Stages

- A Preparing applicant moves to **Ready to submit** automatically when: details complete, application
  form generated here (for that kind of applicant), every blocking check passes and every warning is
  confirmed. The checklist shows Documents: "5 of 5 checked".
- A Ready-to-submit applicant whose files change so that a check fails goes back to **Preparing**.
- Folder missing → **Needs fix** (above).
- The website shows the same checklist and stages but can't link or read folders (its actions say
  "In the desktop app", as today).

## What the server stores (new)

Per applicant: documents linked (yes/no), checked / total counts, the confirmed warnings (rule, who,
when, and a fingerprint of what was confirmed), and the signature results (signed / not signed /
unclear-then-marked, by whom). **No files, paths, file names or images.** Updates need
`applicants.edit` on that applicant.

## Screens

**See what's missing** (desktop, opened from the checklist):

```
Documents for ANITA SURESH PATIL                    Folder: …/Customers/Anita Patil  [Open folder]
──────────────────────────────────────────────────────────────────────────────────────────────────
✓ Photo             photo.jpg → 160×210, 14 KB                                   [View]
✓ Photo proof       photo-proof-aadhaar.pdf, 410 KB                              [View]
✓ Address proof     address-proof-electricity-bill.jpg → 820 KB (was 2.4 MB)     [View]
✓ Application form  application-form.pdf
     Signatures: old name ✓  new name ? unclear                    [Check signatures]
! Legal document    none           Expected: affidavit (middle name changed)    [Confirm anyway]
✕ Unknown file      IMG_2041.jpg   Rename it to the slot it's for.               [Open folder]
──────────────────────────────────────────────────────────────────────────────────────────────────
2 things to sort out before this applicant is ready to submit.
```

**Check signatures:** each box cropped from the scan, large, with **Signed** / **Not signed**.

## Acceptance criteria (each becomes a test first)

Pure rules (`@bc/core`):
1. File names map to slots per the table (case, spaces, hyphens, underscores; extensions); unknown and
   hidden files handled; numbered pages grouped and gaps reported; duplicate slots reported.
2. Checks 1–7 produce the right blocking problems and warnings for a given set of slots and details;
   minor and middle-name rules fire exactly when they should.
3. A confirmed warning stays confirmed until its fingerprint changes.
4. Stage rules: Preparing → Ready to submit only when everything passes; back to Preparing when a check
   fails; Needs fix when the folder is missing.

File preparation (desktop, with sample files in the repo):
5. Photo comes out 160 × 210, JPEG, 5–20 KB; too-small photos flagged.
6. Oversized JPGs fit under 1 MB; multi-page sets become one PDF ≤ 1 MB in page order; impossible cases
   flagged; originals untouched.
7. Unreadable files flagged with a reason.

Signatures (with sample scans: blank, signed, minor signed by guardian, turned 2°, faint):
8. Signed and empty boxes are told apart on all samples; turned and scaled scans still match; poor
   matches and faint scans come back "unclear", never "signed".

Desktop app:
9. Sign-in through the browser returns to the app; the sign-in survives a restart; Sign out removes it.
10. Link folder stores the path locally and tells the server only linked + counts.
11. Adding, renaming and removing files updates the checklist within a few seconds.
12. A moved folder puts the applicant in Needs fix with Link folder again.
13. Confirming a warning records who and when; changing the related file or detail clears it.

Backend:
14. The new document-status endpoint stores counts, warning confirmations and signature results,
    checks `applicants.edit` and scope, and rejects anything that looks like a file or path.
15. The shared contract suites cover it for both the sample client and the backend.

Build:
16. CI builds a Mac `.dmg` and a Windows `.exe` that install and open to the sign-in screen.

## Out of scope

- Aaple Sarkar login, portal filling, uploads, submission, the "Logged in to Aaple Sarkar" status
  (spec 0005); payment and receipts (spec 0006).
- Reading typed agent forms by OCR (scenario 3 in the feature notes) and comparing printed text with
  typed details: a later spec, once sample scans exist.
- Code signing and automatic updates (see Questions).
- Picking district/taluka/village from the pincode automatically (today it's picked by hand).

## Questions

1. **Signing the installers:** fine to ship **unsigned** for now (each person clicks past a one-time
   warning)? Signing for Mac needs an Apple Developer account (about $99 a year); for Windows a
   code-signing certificate. Both can be added later without changing the app.
2. **Which computers first?** Mac, Windows, or both from day one? (Both are built either way; this
   decides which I test hands-on with you first.)
3. **Sample scans:** can you put a few real, signed application-form scans (blank, signed, a minor's
   with a guardian signature, a skewed one) somewhere I can read, with customer details you're happy
   for me to see? They're needed to tune the signature check and stay out of the repo; I'd make
   synthetic ones for the tests.
