# Spec 0025: File again after a DGPS rejection

Status: **approved** (2026-12-29; plan, build and merge approved with it)
Workflow: spec → plan → build (tests first)
Changes: spec 0009 (when details can be edited), 0012 (rejected applicants), 0014 (search), 0004 (file names), 0006
(receipts). Desktop and web app. Portal facts: "After a DGPS rejection" in `docs/portals/gazette-name-change.md`.

## Why

DGPS never looks at a rejected application again, even if it's updated on the portal (tested 21 to 29 Dec 2026). A new
application has to be filed and paid for. Today a rejected applicant is stuck in Needs fix, and filing again means
typing a copy by hand.

## One row per customer

The new application is filed from the **same row, with the same Sr. No.** The rejected application is kept on the
applicant's page as a record. Everything else (daily DGPS check, payment, gazette pages) uses the new application only.

## In Needs fix

A rejected applicant's row shows DGPS's reason, as now, with:

- **File again**: opens the File again window.
- **Edit**: every detail can be edited; the changes are for the new application.
- **Link folder again** (desktop), and **View documents** when a folder is linked on this computer.
- **View on DGPS** and **Archive**, as now.

## The File again window

- Says which application was rejected and why, and that this files a **new application, with a new ID and a new ₹500
  fee**.
- **Something isn't in order** (details missing, printed form no longer matches, folder not linked or gone, any problem on
  the documents page): lists it, and File again can't be pressed.
- **The files are the same as last time:** "The documents haven't changed since the rejected application. DGPS would
  probably reject them again." The button then reads **File again anyway**.
- **The app can't tell** (filed before this version): "Check that the documents are fixed before filing again."
- **File again** moves the applicant straight to **Ready to submit**, not Preparing. The server makes the same checks.

"The same" means the same file contents. The desktop app sends one fingerprint of the folder's documents with its report;
no names or contents. It's remembered when the application is submitted, or at the rejection for those submitted earlier.

## Showing it was filed again

A **Filed again** tag beside the name, in every tab and the Submit window. From the second time: "Filed again (2)".
Clicking it opens the applicant's page.

| Tab | Under the name |
|---|---|
| Preparing, Ready to submit | "Rejected 17 Dec: Document not seen properly and readable." |
| Submitted | "New application: ₹500 to pay." |
| Paid and later | nothing extra |

The reason leaves out DGPS's standard opening ("Your application is in rejected due to"); Needs fix and the applicant's
page keep DGPS's words exactly. The Submit window says how many of the batch are filed again, and that each is a new
application with a new ₹500 fee.

## Earlier applications

On the applicant's page, newest first: application ID (tap to copy), when it was paid and the transaction number, when
DGPS rejected it and why, who filed again and when, and the names as filed if they were changed since. With **View on
DGPS** and, on the desktop, **Receipt**.

Searching for an earlier application ID finds the applicant.

## Receipts

- `receipt-<application ID>.pdf` in the applicant's folder is ignored by the document checks. It used to count as an
  unknown file, which would stop every File again from the same folder.
- Receipt opens the receipt of the application asked for, never an earlier one's.

## Who

- File again needs `applicants.submit`; editing and linking need `applicants.edit`, as now.

## Not in this spec

- Applicants already copied by hand (Gazz-17 and Gazz-43): archive the old one.
- Withdrawing applications or refunds: the portal offers neither.
