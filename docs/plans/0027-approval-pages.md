# Plan 0027: Approval pages, and the Approved tab by date

Spec: `docs/specs/0027-approval-pages.md` (spec approved, plan, build and merge pre-approved 1 Jan 2027). Tests first.

1. Contracts: `ApplicantSummary.approvalPage` (when, by whom). No new stage, so older desktop versions ignore it.
2. Core: `approvalDays` groups Approved by the India day of `dgps.decidedAt`; `approvalPageRecord` sets or clears the
   mark (Approved and Published); `approvalPagesProblem` checks a request. Approved rows can be ticked.
   `approval-<application ID>.pdf` is ignored when reading a folder.
3. Backend and both API clients: `POST /approval-pages { ids, printed }`. Contract tests.
4. Desktop, main process: one hidden window per applicant on DGPS's page, searched, checked, printed to an A4 PDF with
   background colours off. Saving: the chosen folder, and the copy in the linked folder. A file that is open in another
   program is a problem for that applicant only; an earlier combined file is never overwritten.
5. Desktop, app window: goes through the applicants one at a time, stops when DGPS stops answering, and joins the PDFs.
6. UI: `ApprovalDays` for Approved; the selection bar; Approval page on Published and History rows; the result.
7. In Electron against a stand-in DGPS page: the PDF is one A4 page with the right text. Look at the tab in a browser at
   desktop and phone width.
8. Checks, pull request, CI, merge (releases a new desktop version). Update the project docs.
