# Plan 0012: DGPS decision after payment

Implements [spec 0012](../specs/0012-dgps-status.md). Status: **approved** (2026-12-16, pre-approved by the owner).

## What DGPS answers (read on real applications, 16 Dec 2026)

`POST CitizenApplicationStatus.aspx` (the page's hidden fields + `ddlServiceName=2239`, `txtApplicant`,
`btnSearch=Search`). The answer is in two elements:

| Case | `grdShowDetails_Name_lblRegistrationNo_0` | `lblStatusMessage` |
|---|---|---|
| Approved | `M-26516837` | "Your application approved by DGPS." |
| In process | empty | "Your application is in process" |
| No record (not paid) | absent | absent |
| Rejected | not seen yet | expected to contain "reject" and the reason |

Rules (never guess): approved needs both a registration number and "approved"; a message containing
"reject" is a rejection, kept word for word; "in process" or no record is not decided yet; anything else
is "couldn't read", with DGPS's message kept.

## Build step 1 result: DGPS doesn't answer our server

From a preview deployment in Vercel's Mumbai region (bom1), loading the status page timed out twice
(10 s), while it answers a browser in about a second: DGPS seems to drop requests from cloud servers.
So, as the spec allows, the **desktop app** asks DGPS (from the office connection) and reports each
answer to the backend; no Vercel cron. The automatic check runs about 30 s after the app opens, then
hourly looks whether today's check (India's day) has run.

## Where each piece lives

```
contracts  "approved" after "paid" in PIPELINE_STAGES; ApplicantSummary.dgps {outcome, checkedAt,
           registrationNumber?, message?}; DgpsCheckRun {at, trigger, ok, counts, remaining, problem?}
core       dgps/status.ts   parseDgpsStatus(html), dgpsForm(html, applicationId)
           dgps/records.ts  dgpsCheckedRecord(applicant, answer, ctx), dueForDgpsCheck(applicant)
           paidRecord leaves Approved and DGPS-rejected applicants alone
core       dgpsAnswerProblem, dgpsReportedRecord (once decided, later reports change nothing),
           dgpsRunProblem
backend    POST /gazette-name-change/applicants/:id/dgps (applicants.pay, recorded as "DGPS check"),
           GET / PUT /gazette-name-change/dgps-check (last run, in settings "dgps_check")
api-client reportDgpsAnswer(), saveDgpsCheck(), lastDgpsCheck()
desktop    dgpsClient.ts  GET page → POST search (cookies kept, 10 s timeouts)
           dgps.ts        DgpsChecker: Paid applicants one at a time with a pause, stops if DGPS
                          doesn't answer; automatic once a day while open, Check status at once
           dgpsWindow.ts  View on DGPS: DGPS's page in a window, filled and searched
           Check payments skips Approved and DGPS-rejected applicants
ui         Approved tab; registration number / "not decided yet" / "couldn't read" on rows and page;
           Check status (desktop) and the last-check line on Paid; View on DGPS (website: opens DGPS
           and copies the application ID)
```

## Steps (tests first)

1. Prove the site answers our server (temporary route on a preview deployment; removed before merge).
   It didn't (see above).
2. contracts + core: parser (fixtures with made-up names), records, payment guard.
3. backend routes and clients; contract suite.
4. desktop checker, client and window; UI.
5. Full check, visual check, PR, merge, deploy.
