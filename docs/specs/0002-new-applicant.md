# Spec 0002: New applicant and application-form generation

Status: **approved** (2026-12-11)
Workflow: spec → plan → build (tests first)
Depends on: spec 0001 revision 4 (dashboard, Preparing stage). Template: `packages/core/assets/forms/gazette-name-change/NameChangeAppFormEng.pdf`.

## Purpose

Let staff enter an applicant's details once, check them against the portal's rules, and, for
applicants who don't already have a filled form, **generate the official application form filled in,
ready to print and sign**. The same screen edits an applicant later (the dashboard's *Edit details*).

Usable on the website and the desktop app. Saves through the `ApiClient` (mock until spec 0003).

## What is entered

| Field | On the form | Rules (from the portal unless noted) |
|---|---|---|
| Source | n/a | Generated form / Handwritten form / Agent typed form. Required. |
| Old name: Name, Father's/Husband's name, Surname | Old Name row, three boxes | Name required; the others optional. **Letters and spaces only**: no `.` `,` `'` `-` or any other character (the portal rejects them). More than one word per box is allowed. |
| New name: same three parts | New Name row, three boxes | Same as old name. **Must differ from the old name.** |
| Reason for change of name | Below "Reason for change of Name" | Required, one line, up to 100 characters (the portal allows 500, but a reason is never longer than a line). **Common reasons** sit under the field as one-click entries (change in name / first name / middle name / surname, due to marriage, spell correction in first name / second name / both / surname, change in religion); a click fills the field, which can still be edited. |
| Address | Corresponding address, Address | Required, **up to 100 characters** (portal limit). English characters only. |
| Pincode | Corresponding address, Pincode | Required, 6 digits starting with 4 (Maharashtra). |
| Mobile No (printed on the form) | Corresponding address, Mobile No | **Optional**, empty by default. 10 digits when given. **Only printed on the form** (left out when empty): the portal fills in and locks the logged-in account's own mobile, so we never touch it there. |
| Minor | Guardian signature line | Tick if the applicant is under 18. **Recorded only**: it changes nothing on the portal (see below); the document rules use it (spec 0004). |
| District, Taluka, Village (optional) | n/a (portal only) | Chosen from the **same lists as Aaple Sarkar**, each list depending on the one before (district → taluka → village), with type-to-search. Optional here; the automation needs them, so if left empty they're asked for before submitting (spec 0005). |

Printed but not entered:
- **Corresponding address → New Name**: the new name, filled automatically.
- **Tel. No**: left blank.
- **Signatures, thumb impressions, the names written under them, and the dates**: left blank for the
  applicant to fill by hand. For minors, the **guardian's signature** line is also signed by hand.

Signatures are never verified as belonging to anyone. The document checks (spec 0004) only confirm a
signature is **present** in each required place: old-name and new-name signatures, plus the guardian's
for minors.

**On the portal, the applicant details always belong to the account holder** (Burhani Compugraphy), never
the person whose name is changing. Category is always Open, and the date of birth, salutation, gender,
email are always the account holder's, and the portal fills in and locks the account's own mobile. This holds for every applicant,
including minors and any caste. Only the **old and new names, reason, address, pincode and
district/taluka/village** come from the applicant. The automation (spec 0005) uses exactly this split.

## Location lists (district, taluka, village)

The portal only serves these lists to a logged-in session, so the app can't fetch them live from the
website. Instead, the app ships with a **saved copy of the Aaple Sarkar lists** (taken once from a
logged-in session, with the date it was taken), loaded one district at a time. The first copy was
taken on 11 Dec 2026: 36 districts, 386 talukas, 45,519 villages (`scripts/split-locations.mjs` turns a
copy into the bundled files). A full refresh is a **manual "Refresh lists" button** in the desktop app
later (it needs the portal login and takes about 3 minutes); it is never run automatically or per
submission, because the automation keeps the copy current as described below. If a saved value is later missing from the portal,
the automation stops and asks for it rather than guessing.

**When the portal's lists change** (agreed rule, implemented with the automation, spec 0005):
- The automation reads the live lists while filling. If an applicant's saved district, taluka or village is
  not in the live list, **that applicant is not submitted**: it moves to *Needs fix* ("Village 'Airoli' is no
  longer in the portal's list for Thane") with **Choose village** offering the current options. The rest of
  the batch continues. **No default value is ever filled in.**
- Differences only in letter case or spacing are matched automatically; anything else is never guessed.
- Every live read refreshes the saved copy; when a saved value disappears, affected applicants are moved
  to *Needs fix* straight away.

Entry conveniences:
- Typing is converted to **BLOCK LETTERS** as you type, as the form requires. Extra spaces are removed.
- Every check runs as you type, with the message next to its field.
- **Incomplete details can be saved**: missing fields are listed in the dashboard's Preparing checklist.
  A value that is filled in but **invalid** (e.g. a digit in a name, a 120-character address) blocks saving
  until corrected.
- If an applicant with the same old and new name already exists, a warning asks you to confirm it's a
  different person. It doesn't block.

## Stages after saving

- Every new applicant goes into **Preparing**, whatever the source and whether or not the details are
  complete. It moves to *Ready to submit* when the details are complete and the documents pass their
  checks (documents: spec 0004). Generating the form is never a condition.
- **Editing** keeps the stage, except: an applicant in *Needs fix* for "Edit details" returns to the stage it
  left once its details pass; a *Ready to submit* applicant whose edit leaves the details incomplete goes
  back to *Preparing*.
- Editing names, the address or the pincode of a **Generated form** applicant whose form was already
  generated shows: "The printed form no longer matches. Generate it again and get it signed again."

## The generated form

- The template page stays exactly as it is. Text is placed on top of it, in block letters, at fixed
  positions. Nothing on the official page is redrawn or changed.
- **Fitting**: each value is measured before it's placed.
  - **Name boxes** (one line): printed at normal size; if too wide, the size steps down to a readable
    minimum. If it still doesn't fit, **the form isn't generated** and the field shows "Too long to fit
    the form's box". Never cut short or abbreviated.
  - **Reason**: written on the dotted line after "Reason for change of Name", starting where the dots
    start and sitting just above them; wraps onto the full-width lines below if needed, and shrinks only
    if the lines run out.
  - **Corresponding address**: the new name stays on its own line after "New Name". Address, pincode
    and mobile are **one block** that starts on the Address row and flows across the rows below
    (Pincode, Tel. No, Mobile No) using the full width: `<ADDRESS>, PINCODE: <pincode>, MOBILE NO:
    <mobile>` (the mobile only when one was typed). The labels keep the pincode and mobile readable once they're off their own rows. A word
    longer than a whole row is broken between letters rather than refused.
  - The scan is turned very slightly (lines rise about 0.4 pt per 100 pt to the right), so all text is
    drawn at the same small angle and stays on the printed rows.
- Output: **one-page PDF**, named `Application form - <NEW NAME>.pdf`. Generated on the device (browser
  or desktop app), never on the server.
- After generating: **Download** and **Print** buttons, with a preview of the page.

## Screen

```
┌────────────┬──────────────────────────────────────────────────────────────┐
│ Burhani    │ ← Dashboard                                                  │
│ Compugraphy│ New applicant                                                │
│            │                                                              │
│            │ Where the form came from  (•) Generate it here               │
│            │                           ( ) Handwritten form  ( ) Agent... │
│            │ Old name   [NAME      ] [FATHER'S/HUSBAND'S] [SURNAME    ]   │
│            │ New name   [NAME      ] [FATHER'S/HUSBAND'S] [SURNAME    ]   │
│            │ Reason     [                                            ]    │
│            │ Address    [                                     ] 64/100    │
│            │ Pincode    [      ]   Mobile on form [9xxxxxxxxx]            │
│            │ ☐ Applicant is a minor                                       │
│            │ Location (optional)  District ▾  Taluka ▾  Village ▾         │
│            │                                                              │
│            │        [Cancel]  [Save]  [Save and generate form]            │
└────────────┴──────────────────────────────────────────────────────────────┘
```

- Opens as **its own page** from *New applicant* on the dashboard, and from *Edit details* / *Generate
  form* on a row. *← Dashboard* and *Cancel* return without saving (asking first if anything was typed).
- **Save and generate form** appears only for *Generate it here*.
- On save, return to the dashboard on the tab the applicant is now in, with a confirmation
  ("Saved RAVI KUMAR VERMA").

## States

- Saving: buttons disabled, "Saving…". Failure: "Couldn't save. Check the connection and try again.",
  with everything typed kept.
- Generating: "Preparing the form…". A fitting failure names the field to shorten.

## Acceptance criteria (each becomes a test first)

Logic (`@bc/core`, pure):
1. Normalising: uppercase, trims, collapses inner spaces; applies to names, reason and address.
2. Validation returns a message per field for every rule in *What is entered* (names: letters and spaces
   only; mobile 10 digits), and none for valid input.
3. Old and new name identical (after normalising) is an error on the new name.
4. Stage after save follows *Stages after saving*: always Preparing for new applicants; the edit
   exceptions; and the list of missing fields for incomplete details.
5. Duplicate check flags an existing applicant with the same old and new name (ignoring the one being edited).
6. Form layout: each value is placed inside its box. Names shrink but never below the minimum size;
   a name that can't fit returns a "too long" error for that field. A 100-character address (with
   pincode and mobile) and a 100-character reason always fit, at full size.
7. Generated PDF: one page, same size as the template, the template content unchanged, file name as
   specified; the mobile number is printed only when one was typed.
8. Location lists: talukas offered are exactly those of the chosen district, villages those of the chosen
   taluka; changing the district clears taluka and village; all three may be left empty.

UI:
9. New applicant page: fields, block-letter conversion, messages beside fields; Save allowed with missing
   fields but blocked by invalid ones.
10. Save and generate form appears only for *Generate it here*, and produces Download and Print.
11. Editing opens with the saved values and keeps or changes the stage per the rules; the "printed form
    no longer matches" notice appears when it should.
12. Cancel with unsaved changes asks first; a failed save keeps what was typed.
13. Dashboard: New applicant, Edit details and Generate form open this page; returning shows the
    confirmation on the right tab.

## Out of scope

- Suggesting district / taluka / village from the pincode and address: with the automation (spec 0005).
- Refreshing the saved location lists from the portal: desktop app (spec 0004 or 0005).
- Checking signatures are present on the scan (including the guardian's): document checks (spec 0004).
- Document rules that use these details, e.g. minor → birth certificate required, middle name changed →
  affidavit required. These **warn and need confirming rather than block** (spec 0004; see
  `docs/features/gazette-name-change.md`).
- Reading details from typed agent forms (OCR): later spec.
- Marathi version of the form.
