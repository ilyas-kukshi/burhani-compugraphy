# Plan 0009: Edit an applicant until the portal has it

Implements [spec 0009](../specs/0009-edit-until-portal.md). Status: **approved** (2026-12-12, pre-approved).

## Where each piece lives

```
packages/core     applicant/stages.ts   detailsEditable({stage, applicationId?, portal?}): no ID and stage in
                                        preparing | ready_to_submit | needs_fix
                  applicant/records.ts  editedApplicantRecord refuses when not editable
                                        (RecordResult gains an optional message)
                  dashboard/stages.ts   Details item: "Edit" once complete
apps/backend      routes: saved() passes the message (409-free: 400 invalid with the message)
packages/api-client  Mock uses the same record rule (no change beyond core)
packages/ui       ApplicantList: names link to the applicant; Edit button for ready_to_submit / needs_fix
                  ApplicantPage: read-only mode (fieldset disabled, note, no buttons)
```

## Steps (tests first)

1. core: `detailsEditable` table; `editedApplicantRecord` refuses with an ID; Details item "Edit".
2. backend contract suite: PUT on a submitted applicant → invalid with the message (memory and MongoDB,
   and the sample client through the shared suite).
3. ui: Dashboard/ApplicantList tests (Edit on Details, Edit on Ready and Needs fix, names open the
   applicant, none on Submitted); ApplicantPage read-only test.
4. Full suite, visual check, PR, merge, release.
