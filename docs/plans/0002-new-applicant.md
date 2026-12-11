# Plan 0002: New applicant, form generation, Preparing stage

Implements [spec 0002](../specs/0002-new-applicant.md) and [spec 0001 revision 4](../specs/0001-dashboard.md)
(the Preparing stage). Status: **draft, awaiting approval**.

## New dependencies

| Package | Used by | Why |
|---|---|---|
| `pdf-lib` | `@bc/core` | Writes text onto the template PDF. Pure JavaScript: runs in the browser and in Node/Electron, so form generation stays in core and works offline. |

Text is set in Helvetica Bold (built into PDF, no font file needed); block letters only, so its character
set is enough.

## Where each piece lives

```
packages/contracts/src/features/gazette-name-change/
  applicant.ts      Stage: "preparing" replaces details_entered + awaiting_documents.
                    ApplicantSummary gains a `checklist` (details missing count, form generated?,
                    documents linked/checked). New: ApplicantDetails, Applicant, Location, Settings.
  locations.ts      District / Taluka / Village list types + snapshot metadata.

packages/core/src/features/gazette-name-change/
  applicant/
    normalize.ts    block letters, trim, collapse spaces                                (AC 1)
    validate.ts     per-field errors + missing fields (letters-only names, 100-character limits,
                    pincode ^4\d{5}$, mobile 10 digits, old ≠ new)                       (AC 2, 3)
    stages.ts       stage after save / after edit; checklist from details               (AC 4)
    duplicates.ts   same old + new name, ignoring the one being edited                  (AC 5)
  form/
    fields.ts       the template's box positions (calibrated once, see step 4)
    layout.ts       pure: details → text placements, shrinking/wrapping; "too long"     (AC 6)
                    errors. Takes a text-measuring function, so it's testable without a PDF.
    render.ts       pdf-lib: template bytes + placements → PDF bytes and file name       (AC 7)
  locations/
    cascade.ts      choosing a district clears taluka + village, etc.                   (AC 8)
  dashboard/        rev. 4: Preparing replaces two stages; opening rule falls back to Preparing

packages/core/assets/locations/aaple-sarkar/
  index.json        districts + snapshot date
  <districtId>.json talukas and their villages, one file per district (loaded on demand)

packages/api-client/src/
  ApiClient.ts      + getApplicant, createApplicant, updateApplicant, markFormGenerated, getSettings
  mock/             in-memory implementations; sample data moved to the Preparing stage with checklists

packages/ui/src/
  features/gazette-name-change/applicant/
    ApplicantPage.tsx      new/edit page: source, names, reason, address (count), pincode,
                           mobile on form, minor, optional location; save/cancel     (AC 9, 11, 12)
    LocationPicker.tsx     three dependent searchable lists (accessible combobox)        (AC 8)
    FormReady.tsx          preview + Download + Print after generating                   (AC 10)
  features/gazette-name-change/dashboard/
    PreparingChecklist.tsx details / form / documents items with actions              (0001 AC 15)
  LocationSource           interface; the host app supplies how list files are loaded

apps/web/
  hash routes: #/ (dashboard), #/applicants/new, #/applicants/<id>
  serves the template PDF and location files as static assets
```

Routing is done in the host app (a few lines of hash routing), not in `@bc/ui`. Pages take callbacks
(`onSaved`, `onCancel`), so the desktop app can route them its own way.

## Order of work (red → green → refactor)

1. **Contracts**: Preparing stage, checklist, details, locations, settings types. Fix compile errors.
2. **Dashboard revision 4, test-first**: core (counts, opening rule) and UI (tabs, PreparingChecklist)
   with mock data. Keeps the dashboard green before the new page exists.
3. **Applicant logic, test-first**: normalize → validate → old ≠ new → stages/checklist → duplicates.
4. **Form calibration**: measure every box on the template (render it to an image, read the pixel
   positions, convert to PDF points), record them in `fields.ts` with a comment per box.
5. **Form layout and render, test-first**: placements stay inside boxes; minimum sizes; "too long"
   errors; 100-character address and 100-character reason fit; PDF is one page, template size.
6. **Visual check of the form**: generate forms with short, typical and worst-case values, render them to
   images and look at them; adjust sizes/offsets until text sits cleanly in every box.
7. **Location snapshot** *(needs you, once)*: you log in to Aaple Sarkar in the built-in browser; I read the
   district → taluka → village lists through the portal's own dropdown requests (read-only, paced, nothing
   submitted) and save them with the date. A test checks the files are complete and consistent.
8. **API client**: new methods on the interface and the mock, test-first.
9. **UI, test-first**: LocationPicker → ApplicantPage (new and edit) → FormReady → dashboard wiring.
10. **Web app**: routes and assets; run it.
11. **Visual review**: screenshots of the page (desktop and phone) and of generated forms; fix.
12. **PR**: CI green, screenshots, sample generated form attached.

## Risks

- **Box positions on a scanned template** are approximate (the scan is slightly skewed). Mitigation: step 6
  checks real output by eye at worst-case lengths; positions are in one file to adjust.
- **Location list size**: roughly 45,000 villages. Split per district so the website loads only what's
  chosen; measured in step 7.
- **Portal list request format** is learned during step 7 (it's the same request the dropdowns make);
  if the portal throttles, the copy is paced and resumable.
