# Plan 0023: Published and History tabs, by gazette issue

Spec: `docs/specs/0023-published-by-issue.md` (plan, build and merge pre-approved 25 Dec 2026). Tests first.

1. Contracts: `ApplicantSummary.gazettePages` (when, by whom). **No new stage**: History is a published applicant with
   that mark, worked out in core (`tabOf`). Desktop apps not updated yet (the Mac is on 0.1.52) don't know a "history"
   stage; they ignore the mark and keep showing everyone in Published.
2. Core: `ListTab`, `tabOf`, `TAB_LABELS`; counts, opening tab, filter and selection go by tab. `gazetteIssues` groups
   by issue. `gazettePagesRecord` sets or clears the mark; `gazettePagesProblem` checks a request.
3. Backend and both API clients: `POST /gazette-pages { ids, made }`, for many applicants in one request. Contract tests.
4. Desktop: the page maker's result says whose pages were made (`madeIds`).
5. UI: History tab; `GazetteIssues` for Published and History; Mark as made and Move to Published; open sections and
   Show more remembered with the rest (spec 0022).
6. Backlog: load older issues only when needed. Look at it in a browser at desktop and phone width.
7. `npm run check`, pull request, CI, merge (releases a new desktop version). Update the project docs.
