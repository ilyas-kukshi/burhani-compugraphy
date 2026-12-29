# Plan 0021: Document status after Ready to submit

Spec: `docs/specs/0021-documents-when-ready.md` (approved 25 Dec 2026, plan, build and merge pre-approved). Tests first.

1. **Contracts and core.** Two optional fields on the applicant list: `documentsReady` (count, checked at), worked out
   for Ready to submit from the last folder report; `movedBack` (reason, at), kept on the record. A folder report that
   takes an applicant out of Ready to submit sets `movedBack`; later checks update the reason, and it goes when
   nothing is wrong any more. Edits never set it. No folder names or paths.
2. **Desktop.** `linkedHere` becomes `linkedFolders`: applicant, folder, and when it was last read *and* reported.
   Fix: a change that arrives while the folder is being read is read again afterwards (it was missed until the next
   change), so the time shown is true and Submit never uses files from an older read.
3. **Dashboard rows.** One `DocumentsLine` for the row and the Submit window. New action `view_documents`, desktop
   only. The Preparing checklist offers it once its documents are in order. The note on rows moved back.
4. **Message.** `MovedBackNotice` at the top of the dashboard; Dismiss lasts until the app is opened again.
5. **Submit window.** Link here and Leave out for applicants not linked here; ones no longer ready are taken off,
   and never sent.
6. `npm run check`, look at the screens in a browser, pull request, CI, merge, check the release.
