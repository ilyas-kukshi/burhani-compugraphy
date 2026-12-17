# Spec 0013: Published in the gazette, and the gazette pages

Status: **approved** (2026-12-17)
Workflow: spec → plan → build (tests first)
Changes: spec 0012 (the daily DGPS check also watches Approved applicants), spec 0001 (dashboard tabs).

## Purpose

After DGPS approves an application, its notice is printed in the weekly Maharashtra Gazette, Part Two
(Change In Name), usually a week or more later. The operator needs, for each applicant, the issue's first
page and the page with the applicant's entry, with the entry boxed. The app should notice publication by
itself and make those pages for many applicants at once, downloading each weekly issue only once.

## What DGPS's site gives (see `docs/portals/gazette-name-change.md`)

The public status page (spec 0012), searched by application ID:
- **Not published yet:** "approved by DGPS", and the "View Gazzets" link is empty.
- **Published:** "View Gazzets" works, and the page carries the issue's **batch number** (e.g. 3389).
  Following the link returns the whole weekly issue as a PDF (about 5.5 MB, 1,000+ pages).

So publication is known without downloading anything, and the issue can be fetched again at any time from
the application ID alone. The page with the entry is only known by reading the issue.

## Daily check: no downloads

- The desktop app's daily DGPS check (spec 0012) also searches every **Approved** applicant.
- When View Gazzets is working, the applicant moves to a new stage **Published**, with the batch number and
  the date it was seen. Nothing is downloaded.
- Still not published **4 weeks after approval**: the applicant stays Approved, and the row shows
  "Not in the gazette 4 weeks after approval. Check with DGPS." (shown, not moved to Needs fix).
- Check status (spec 0012) does the same at once.
- Like the DGPS check, this runs only in the desktop app (DGPS doesn't answer cloud servers).

## Gazette pages: many applicants in one go

- On the **Published** tab, select applicants (as for Submit) and press **Gazette pages (N)**.
  Desktop app only; the website says "Open the desktop app to make gazette pages."
- The app asks where to save (the last folder is remembered), then:
  1. groups the selected applicants by batch number and downloads each issue **once**;
  2. finds each applicant's entry by registration number;
  3. makes each applicant's two pages: the issue's first page, then the applicant's page with a red box
     around the whole entry (old name with registration number, new name and address);
  4. saves **both**:
     - one PDF per applicant: `<NEW NAME> - <registration number>.pdf`;
     - one combined PDF with every applicant's two pages in order, for printing:
       `Gazette pages <date> (<N> applicants).pdf`;
  5. forgets the downloaded issues. Nothing is stored on the server or kept by the app.
- Progress while it runs ("Downloading the 10–16 Dec issue… Finding 7 applicants…"), then a summary:
  "Made pages for 9 applicants in 2 files plus 1 combined file." Anyone not made is listed with the
  reason ("M-26489296 isn't in the 10–16 Dec issue"); the others are still saved.
- The pages are redrawn as sharp images (the issue PDF is locked against changes), so they look the same
  printed.
- Opening the folder afterwards: a **Show files** button.

## The applicant

- Published applicants show the batch number and when publication was seen, on the row and the applicant
  page. **View on DGPS** (spec 0012) stays available: on DGPS's page, View Gazzets gives the whole issue.
- Published applicants are read-only, like Approved ones.

## First build step

Prove on the real 10–16 Dec issue that the app can find a registration number in the PDF's text and
place the box around the whole entry. If the text can't be read reliably, stop and report before building
the rest.

## Who

- Seeing publication: whoever can see the applicant.
- Gazette pages: whoever can see the applicants (it only reads public gazettes).

## Not in this spec

- Resubmitting after a DGPS rejection (later).
- Other divisions than the one DGPS publishes each applicant in: the issue comes from the applicant's own
  View Gazzets link, so the division doesn't need to be known.
