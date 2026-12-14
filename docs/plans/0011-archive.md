# Plan 0011: Archive an applicant (soft delete), restored by an Owner

Implements [spec 0011](../specs/0011-archive.md). Status: **approved** (2026-12-15, pre-approved by the owner).

## Approach

Archiving is a field on the applicant (`archived: {at, by, reason?}`), never a stage: every existing rule
keeps working on the stage, and a few guards refuse work on archived applicants. The list endpoint leaves
archived applicants out unless an Owner asks for them, so tabs, counts, search, duplicate checks, Check
payments and the automatic checks all skip them without changes of their own.

## Where each piece lives

```
packages/contracts  Applicant.archived?, ApplicantSummary.archived?; PERMISSION_NAMES += applicants.archive,
                    applicants.restore; ArchiveRequest {reason?}
packages/core       access: Owner both, Staff archive (edit scope), not restore
                    archive/records.ts  archivedRecord (refuses while a submission runs, bad reason),
                                        restoredRecord (only archived); detailsEditable false when archived;
                                        edit, form generated, change, "started" refuse archived
apps/backend        GET /applicants?archived=true (applicants.restore), POST /applicants/:id/archive
                    (applicants.archive), POST /applicants/:id/restore (applicants.restore); batches refuse
                    archived applicants
api-client          listApplicants({archived}), archiveApplicant(id, reason?), restoreApplicant(id); mock
                    the same; shared contract suite
packages/ui         ArchiveDialog (reason, portal note), Archive in row actions and on the applicant
                    page, Archived (N) link → archived list with Restore (Owner), notes
```

## Steps (tests first)

1. contracts + core records and guards; unit tests.
2. backend routes, clients, contract suite (memory, MongoDB, sample client).
3. ui: dialog, row and page actions, archived list, restore; tests.
4. Full suite, visual check in the app, PR.
