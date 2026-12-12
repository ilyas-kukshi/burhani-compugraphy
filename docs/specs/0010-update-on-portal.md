# Spec 0010: Change a submitted application and update it on the portal

Status: **draft** (2026-12-12)
Workflow: spec → plan → build (tests first)
Changes: spec 0009 (editing stops once the portal has the application), spec 0005 (submitting),
spec 0006 (Pay).

## Purpose

A mistake found after submitting (a wrong detail, a wrong or newer document) can be corrected on the
portal by hand through Open on portal, but not in the app. Until the application is paid, the app
should let the operator change it, and its Submit should update **the same application** on the portal
(same application ID), the way it's done by hand.

## Decided (12 Dec 2026)

- A changed Submitted applicant goes back to **Ready to submit, marked "Update on portal"**. It isn't a
  new application; Submit updates the existing one.
- **Documents: replace all.** An update removes every document on the portal's attached-documents page
  and uploads the current folder again.
- **District, taluka and village** can be changed if the portal allows it; if it refuses, the applicant
  goes to Needs fix with the portal's message.
- **Starting the update**: as for new applicants: select rows on Ready to submit, then Submit. New and
  updated applicants can go in the same batch.
- **Paid is final**: nothing changes once paid (the portal doesn't allow it either).

## Changing a submitted applicant

- Submitted rows (desktop and website) get **Change**, which asks first:
  "Change JOHN DOE's application? It goes back to Ready to submit. The next Submit updates application
  26519 90042 23960 0379016 on the portal (same ID, all documents uploaded again). Pay isn't available
  until then."
- On confirming, the server records the request (who, when) and the applicant moves to **Ready to
  submit** (or **Preparing** if its documents are no longer ready, as for any applicant). It keeps its
  application ID and batch.
- From then on it's editable like any unsubmitted applicant (spec 0009): Edit on the row, the applicant
  page, and the documents page (link a different folder, or change the files in the same folder).
- Its rows show **"Update on portal"** under the stage, with the application ID.
- **Cancel the change** (on the row): back to Submitted without touching the portal, only if nothing
  was edited since; otherwise the operator submits the update.
- Spec 0009's rule becomes: details are editable until the portal has the application, **or while an
  update on the portal is pending**. Paid stays read-only; "Check portal" stays read-only until settled.

## Submitting an update (desktop)

For each selected applicant marked "Update on portal", in the batch's order:

1. **Paid first?** The app reads the portal's list. If the portal shows it paid, it's recorded as Paid
   and nothing is changed ("Already paid on the portal; can't be changed.").
2. **Reopen** the application by its ID (`/Name/ChangeInName?…&Appid=…&Dist=<district it was made
   under>…`), and fill **every field** again from the app's details, the same way as a new application
   (names, salutation, reason, address, pincode, district/taluka/village, minor, account details).
3. **Preview, then Proceed**: the portal saves the same application (the app checks the ID it shows
   is unchanged; a different ID stops the run: Needs fix, "check portal").
4. **Attached documents** (`PressAttach`): delete every document listed, then add the current files slot
   by slot, then check the list shows exactly the expected documents. Continue → payment summary.
5. The payment summary must show the same ID and ₹500 → **Submitted** again, "Update on portal"
   cleared, the new payment-summary link saved (spec 0006).

Anything that fails after step 2 → Needs fix "Retry" (the application still exists; Retry runs the
update again). A portal refusal of a field (for example the location) → Needs fix with its message,
fixable by Edit.

The journal (What happened) records "Updated on portal" with the steps, as for new submissions.

## Before building: what to see on the real portal

The attached-documents page's Delete and Add haven't been used yet. Before building step 4, with the
owner's go-ahead and on an unpaid application of the owner's choosing, the app's builder looks at that
page in the logged-in browser (Delete and Add on one document, put back as it was) to learn how they
work. Steps 2–3 are already known (Open on portal uses them).

## Acceptance

1. Change on a Submitted row, confirmed → Ready to submit, "Update on portal", same ID; editable;
   documents re-checked.
2. Change on a Paid row: not offered; the server refuses.
3. Cancel the change with no edits → Submitted; after an edit, Cancel isn't offered.
4. Submit with a mix of new and updated applicants: new ones are created; updated ones keep their IDs,
   have every field refilled and every document replaced, end Submitted.
5. Paid on the portal before the update runs → Paid, nothing changed on the portal.
6. A field the portal refuses → Needs fix with the message; Edit, then Submit again works.
7. Failure mid-update → Needs fix "Retry"; Retry finishes the update on the same ID.
8. Fake portal (tests): reopen with changed fields saves them; PressAttach Delete/Add works like the
   real one (as seen before building step 4).
