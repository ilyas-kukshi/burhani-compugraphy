# Plan 0022: Back keeps your tab, and search says where it looks

Spec: `docs/specs/0022-keep-tab-and-search-scope.md` (plan, build and merge pre-approved 25 Dec 2026). Tests first.

1. Core `filterApplicants`: the stage applies while searching too; a new `allStages` lets a search ignore it.
2. `dashboard/view.ts`: `DashboardView` (tab, batch, source, query, all stages, scroll, and each applicant's tab when
   last seen). The Dashboard starts from one it is given and reports changes; `AppPages` keeps the latest in memory,
   so signing out or closing forgets it.
3. `returnedFrom` gains `isNew`: a new applicant opens its own tab with filters cleared; others keep the tab, and the
   message names the new tab if it changed. The message goes once another page is opened.
4. `ApplicantList`: the Search in switch, the result line, "more in other stages", and the empty tab's text. Styles
   for desktop and phone.
5. Tests for each acceptance point; look at it in a browser at desktop and phone width.
6. `npm run check`, pull request, CI, merge (releases a new desktop version). Update the project docs.
