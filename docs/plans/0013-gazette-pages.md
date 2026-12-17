# Plan 0013: Published, and gazette pages

Implements [spec 0013](../specs/0013-gazette-pages.md). Status: **approved** (2026-12-17, pre-approved by the owner).

## Where each piece lives

```
contracts  "published" after "approved"; DgpsDecision.decidedAt; Applicant.gazette {batch, seenAt};
           DgpsAnswer.gazetteBatch (with an approval, once View Gazzets works)
core       dgps/status.ts   parseDgpsStatus reads the batch from the page state when View Gazzets works
           dgps/records.ts  due: Paid, or Approved without a batch; approved + batch → Published
           gazette/entry.ts findEntry(text items of a page, registration number) → the entry's box
desktop    main/gazette.ts      fetchGazetteIssue(applicationId): status search → View Gazzets → PDF
                                (session.fetch, like the DGPS check); choose folder, save files, show
           renderer/gazette.ts  pdf.js: text of each page, find entries, draw page 1 and the entry's
                                page to JPEG; pdf-lib: one PDF per applicant + one combined, red box
                                drawn as a vector over the image
           DgpsChecker          also asks about Approved applicants
ui         Published tab with selection and "Gazette pages (N)", progress, summary, Show files;
           batch on rows and page; "Not in the gazette 4 weeks after approval" on Approved rows
```

## Steps (tests first)

1. Prove on the real 10–16 Dec issue: registration number found in the text, box around the entry.
2. contracts + core: parser (batch), records, findEntry (synthetic layouts, then the real issue).
3. desktop: issue fetch (fake fetch), checker; renderer gazette pages (checked in Chromium).
4. ui: tab, selection, button, results; sample data.
5. Full check, visual check, PR, merge.
