# Plan 0025: File again after a DGPS rejection

Spec: `docs/specs/0025-file-again.md` (approved 29 Dec 2026, with plan, build and merge). Tests first at each step.

1. **Contracts.** `EarlierApplication`; `Applicant.earlier`, `.filedDetails` (as filed, kept on the first edit after a
   rejection), `.filedDocuments` (fingerprint); `ApplicantSummary.filedAgain {count, rejectedAt, reason,
   applicationIds}`; `DocumentReport.contents` and `FolderView.contents`.
2. **Core.**
   - `fileAgain/records.ts`: `rejectedByDgps`, `fileAgainCheck` (problems; documents same, changed or unknown),
     `filedAgainRecord`, `rejectionReason`.
   - `detailsEditable` allows rejected ones; an edit keeps the filed details; `summaryOf` gives `filedAgain`.
   - Remember the fingerprint at `submitted`, and at the rejection if there's none.
   - `nextAction` for a rejection is `file_again`; search covers earlier IDs; `receipt-<digits>` is ignored in folders.
3. **Backend and clients.** `POST /applicants/:id/file-again`; `fileAgain(id)` in both clients; contract tests on both.
4. **Desktop.** Fingerprint of the source files while reading a folder. `openReceipt(applicantId, applicationId?)`.
5. **Screens.** `FileAgainDialog`, `FiledAgain` tag and line; row actions; Submit window; applicant page section;
   hint on the documents page.
6. **Check, merge, release.** `npm run check`, look at the screens with sample data, PR, CI, merge, desktop release.
   Project status and context docs.
