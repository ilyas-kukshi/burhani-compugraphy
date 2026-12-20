# Spec 0014: Serial number for every applicant; application and registration numbers copy on tap

Status: **draft** (Gazz prefix, 20 Dec 2026)
Workflow: spec → plan → build (tests first)
Changes: spec 0001 (dashboard list), the applicant page.

## Serial number (Sr. No.)

- Every applicant gets a **Sr. No.**: 1, 2, 3, … in the order they were added, shown with the prefix
  **Gazz** (for the gazette service): `Gazz-128`. The prefix leaves room for other services later, each
  with its own prefix.
- **Existing applicants** are numbered once, oldest first, by the date they were added. New applicants
  continue from there.
- A number is **never reused or changed**: archiving (spec 0011) keeps it, and a deleted or archived
  applicant's number isn't given to anyone else. Two people adding applicants at the same moment still get
  different numbers.
- Shown as the first column of the dashboard list, at the top of the applicant page, in the archived list,
  and in the Submit dialog.
- **Search** finds an applicant by Sr. No. too: "Gazz-128", "gazz128" or "128" match applicant 128 (as well
  as any name or number containing it).
- Gazette pages (spec 0013) put it at the start of each file name: `Gazz-128 - SANA KHAN - M-26489296.pdf`, so the
  files sort in Sr. No. order.

## Application and registration numbers

- The application number is shown **without spaces**, exactly as Aaple Sarkar shows it:
  `2651990042239600379050` (the spaces were only a reading aid). Search still accepts it with or without
  spaces.
- **Tap to copy**, on the dashboard rows and the applicant page:
  - the application number;
  - the registration number (M-…), wherever it is shown.
- After a tap the number briefly shows "Copied"; a screen reader hears "Application number copied".
  It works with the keyboard too (Enter or Space).
- Tapping the number only copies: it doesn't open the applicant (the rest of the row still does).

## Who

- Everyone who can see the applicant sees its Sr. No. and can copy its numbers.

## Not in this spec

- Changing or resetting Sr. Nos. (not offered: they're permanent).
