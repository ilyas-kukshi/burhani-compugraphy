# Spec 0010: Change a submitted application and update it on the portal

Status: **draft, revised after the real-portal check** (2026-12-12)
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
2. **Reopen** the application by its ID (`/Name/ChangeInName?LoginName=…&Appid=…&Dist=<district it was
   made under>&Isold=False`, after the gazette site's `/Name?str=…` page, as Open on portal does) and fill
   **every field** again from the app's details, the same way as a new application.
3. **Preview, then Proceed**: the form is in update mode (`IsUpdate=True`, same `ApplicationId`), so the
   portal saves the same application. The next page must be the attached-documents page for the same ID
   (it shows "Your Application Id : …"); anything else stops: Needs fix, "check portal".
4. **Attached documents** (`/Aspx/PressAttach.aspx`, seen 12 Dec 2026):
   - **Delete** every listed document (each row's Delete link; no confirmation; the page reloads).
   - **Add** each of the app's documents, one at a time: Document Type (Photo Proof 1, Address Proof 2,
     Age Proof 4, Legal Document 9, Application Form 10, Photo 11) → Related Document **by its name**
     (e.g. "Adhar Card", "Affidavit", "Downloaded Application Form", "Photo"; the portal tells them apart
     by name, not value) → the file → Document Information (as the first upload fills it:
     "PhotoProof", "AddressProof", "LegalDocument", "ApplicationForm", "Photo") → **Add**.
   - This page takes **only .jpg/.jpeg up to 1 MB per file**. See "PDF documents" below.
   - Check the list shows exactly the expected documents (type and related document), then **Continue**.
5. The payment summary must show the same ID and ₹500 → **Submitted** again, "Update on portal"
   cleared, the new payment-summary link saved (spec 0006).

Anything that fails after step 3 → Needs fix "Retry" (the application still exists; Retry runs the
update again from step 2). A portal refusal of a field (for example the location) → Needs fix with its
message, fixable by Edit.

The journal (What happened) records "Updated on portal" with the steps, as for new submissions.

### PDF documents (decided 12 Dec 2026)

The first upload page takes PDF; the attached-documents page says it takes only JPG. Documents the app
prepares as PDF (several numbered pages, or a PDF scan) can't be uploaded there as they are. **For now**,
an update with a PDF document stops before touching the portal: Needs fix **"Replace scan"**, "The
affidavit is a PDF (2 pages). When updating, the portal takes only JPG: scan it as one JPG page." Once
the documents are JPG, Submit runs the update.

Later (the owner would prefer it): check whether the page accepts a PDF despite its note, on an
application the owner chooses, and if so upload PDFs as they are.

## Seen on the real portal, 12 Dec 2026 (MUMTAZ ANSARI, 2651990042239600379016, with the owner's go-ahead)

- Reopened by ID, Proceed twice with nothing changed → attached-documents page, same ID, 5 documents.
- The affidavit was viewed (the View link returns the file itself), deleted, and added back from that
  copy: the portal stored the same file (checked byte for byte), filed as Legal Document → Affidavit.
  Done twice, the second time with Document Information "LegalDocument" so the row matches the
  original exactly. Continue → payment summary, same ID, ₹500. Nothing paid; the application is as it was.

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
8. Fake portal (tests): reopen with changed fields saves them; the attached-documents page works like
   the real one (category → related document by name → JPG only ≤ 1 MB → Add; Delete per row; View
   returns the file).
