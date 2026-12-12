# Plan 0010: Change a submitted application and update it on the portal

Implements [spec 0010](../specs/0010-update-on-portal.md). Status: **approved** (2026-12-12).

## Approach in one paragraph

A pending change is a field on the applicant (`portalUpdate`) that rides through the existing stages:
"Change" moves a Submitted applicant back into the document/readiness logic (Ready to submit or
Preparing) without dropping its portal record. Submit already decides per applicant between "create"
and "continue a saved one"; it gains a third branch, **update**: paid check → reopen → refill every
field → save → replace every document on the attached-documents page → payment summary. The fake portal
learns the real attached-documents page as seen on 12 Dec, so all of it is tested before the real one.

## Where each piece lives

```
packages/contracts  Applicant.portalUpdate?: {requestedAt, requestedBy, edited: boolean}
                    ApplicantSummary.updateOnPortal?: true
                    ChangeRequest routes' types
packages/core       applicant/records.ts   changeRequestedRecord (Submitted + portal + unpaid → reconcile to
                                           Ready/Preparing, keeps portal and batch); changeCancelledRecord
                                           (only if not edited → Submitted); edit sets portalUpdate.edited
                    applicant/stages.ts    detailsEditable: also while portalUpdate is pending
                    submission events      "started" allowed for a pending update; "submitted" clears it
                    documents/readiness    unchanged (a pending update is managed like any unsubmitted one)
                    payments               Pay refused while an update is pending
apps/backend        POST /applicants/:id/change, POST /applicants/:id/cancel-change (applicants.submit)
api-client          change(), cancelChange() (Http + Mock); shared contract suite
packages/automation submit.ts  updateSaved(): reopen (after /Name?str) → fillForm (existing) → preview →
                               proceed → same-ID attached-documents page → replaceDocuments → summary
                    attach.ts  readAttached, deleteAll, addDocument(slot, file) by category number and
                               related-document name (slot → name patterns: aadhaar /adh?a+r/,
                               pan, driving|licen, election|voter, passport, electric|light, ration,
                               affidavit, marriage, leaving, birth, bona|leaving, form, photo),
                               txt_DocInfo as the first upload sets it; verify the list
                    run.ts     decision "update" for portalUpdate applicants; hook paidOnPortal(id)
                               before touching the portal; PDF slot → failed "replace_scan" first
                    fakePortal reopen saves changed fields; /Aspx/PressAttach.aspx as the real page
                               (category, cascading related list by name, JPG only ≤ 1 MB, Delete, View,
                               #Countinue); failures: attach_refused, attach_page_missing
apps/desktop        submissions.ts: paidOnPortal via the reader window (spec 0006 list); journal step
                    names for the update
packages/ui         ApplicantList: Change on Submitted (confirm dialog), "Update on portal" + ID under the
                    stage, Cancel change while not edited; Submit dialog counts new vs updates;
                    Pay hidden while an update is pending
docs                portal notes (done), feature notes
```

## Steps (tests first)

1. contracts + core: records (change, cancel, edit marks edited, paid refused), detailsEditable,
   events; unit tests.
2. backend routes + api-client + contract suite (memory, MongoDB, sample client).
3. fake portal: update-mode reopen, attached-documents page; automation tests: update with changed
   fields and documents keeps the ID; paid first → no change; PDF → replace_scan before reopening;
   refused field → Needs fix; failure mid-update → Retry finishes it.
4. desktop wiring (paid check, journal), Electron e2e: change → edit → Submit → same ID, documents
   replaced.
5. ui: Change / Cancel change / badge / Submit dialog / Pay hidden; tests.
6. Full suite, visual check in the app, PR. Then, with the owner, one real update on an application
   they choose.
