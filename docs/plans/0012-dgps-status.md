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

## Where each piece lives

```
contracts  "approved" after "paid" in PIPELINE_STAGES; ApplicantSummary.dgps {outcome, checkedAt,
           registrationNumber?, message?}; DgpsCheckRun {at, trigger, ok, counts, remaining, problem?}
core       dgps/status.ts   parseDgpsStatus(html), dgpsForm(html, applicationId)
           dgps/records.ts  dgpsCheckedRecord(applicant, answer, ctx), dueForDgpsCheck(applicant)
           paidRecord leaves Approved and DGPS-rejected applicants alone
backend    dgps/client.ts   GET page → POST search (cookies kept, 10 s timeouts)
           dgps/check.ts    runDgpsCheck: due applicants, oldest check first, one at a time with a
                            pause, a deadline, stops if DGPS doesn't answer; saves the run in settings
           routes           POST /gazette-name-change/dgps-check (applicants.pay),
                            GET /gazette-name-change/dgps-check (last run),
                            GET /jobs/dgps-status (Vercel cron, Authorization: Bearer CRON_SECRET)
           vercel.json      crons: daily 01:30 UTC (07:00 IST); maxDuration 60
api-client checkDgpsStatus(), lastDgpsCheck(); sample client fakes DGPS answers
ui         Approved tab; registration number / "not decided yet" / "couldn't read" on rows and page;
           Check status button and last-check line on Paid; View on DGPS
desktop    View on DGPS window (fills and searches); Check payments skips Approved and DGPS-rejected
```

## Steps (tests first)

1. Prove the site answers our server (temporary route on a preview deployment; removed before merge).
2. contracts + core: parser (fixtures with made-up names), records, payment guard.
3. backend: client (fake fetch), check run, routes, cron auth; contract suite.
4. clients, UI, desktop.
5. Full check, visual check, PR, merge, deploy; the owner adds `CRON_SECRET` in Vercel.
