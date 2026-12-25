# Spec 0023: Published, by gazette issue

Status: **draft**, waiting for approval. The design was agreed on 2026-12-25.
Workflow: spec → plan → build (tests first)
Changes: spec 0013 (Published tab, gazette pages) and spec 0022 (search on this tab). Other tabs don't change.

## Why

Applicants leave the other tabs, but Published only grows. What needs doing there is making the gazette pages; the
rest is a record to look things up in.

## 1. Two views

A switch at the top of the Published tab: `Pages to make (n)` | `History (n)`. Each applicant is in exactly one.

- **Pages to make**: gazette pages not made yet. Every newly published applicant starts here. It is the view shown when
  the app opens. Everything is listed; there is no Show more. When empty: "All gazette pages are made."
- **History**: gazette pages made. Making them moves the applicant here. When empty: "No gazette pages made yet."
- An applicant is finished when their pages are made. Handing them to the customer isn't tracked.
- The tab keeps its total: `Published (n)`. The chosen view is remembered like the tab (spec 0022).

Example: Gazz-1 to Gazz-5 are in issue A.

| | Pages to make | History |
|---|---|---|
| At first | A: 1, 2, 3, 4, 5 | nothing |
| Pages made for 1, 2, 3 | A: 4, 5 | A: 1, 2, 3 |
| Pages made for 4, 5 | nothing | A: 1, 2, 3, 4, 5 |

## 2. Grouped by gazette issue

Both views have a section per weekly issue, highest batch number first. An issue partly made has a section in each.

- The heading: "Gazette issue 3393", when the app first saw it ("Seen 24 Dec") and how many are in this view. While an
  issue is split, it says so: "2 of 5 left" in Pages to make, "3 of 5 made" in History. It says "issue" because "batch"
  already means a batch of submissions.
- In Pages to make, all sections are open. In History, the newest two are open and the rest closed; a click opens or
  closes one.
- History shows the newest 10 issues. **Show more** adds 10 at a time. This is the only list with Show more.
- Rows: Sr. No., old and new name, M- number and application number; in History also "Pages made 24 Dec". View on DGPS
  and Archive stay. Stage, Source and Updated are left out here.
- The batch and source filters still apply.

## 3. Making pages, from either view

Desktop app only, as now. The website shows both views, without the buttons and ticks.

- **On an issue's heading:** `Gazette pages (n)` in Pages to make, `Make again (n)` in History, for everyone in that
  section.
- **By ticking:** tick anyone in the open view, in one or several issues, then `Gazette pages (n)` or `Make again (n)`.
  A tick on the heading takes the whole section. Changing view clears the ticks.
- With a search or filter on, the heading's button and tick take only the applicants shown.
- Files, folder choice, progress and result stay as in spec 0013.

## 4. Remembering whose pages are made

- The app records the date and who made them, for each applicant whose files were saved. Anyone listed as a problem
  stays in Pages to make. Cancelling the folder window records nothing.
- Making them again updates the date; the applicant stays in History.
- If the files were saved but the record couldn't be, the result says so: "The pages are saved, but the list couldn't
  be updated." Mark as made then fixes it.
- **Mark as made**, in Pages to make when applicants are ticked, moves them to History: for pages made before this version. It asks first.
- **Move to Pages to make** undoes it, in History when applicants are ticked.
- After the update, everyone already published starts in Pages to make, as the app doesn't know about earlier pages.

## 5. Search

- "Published only" searches the open view, closed issues and those behind Show more included. Sections with a match
  open; others are hidden.
- Matches in the other view give a button: "2 more in History. Show" or "2 more in Pages to make. Show".
- "All stages" gives one plain list, as now.

## Not in this spec

- Loading older issues from the server only when needed. The app still loads the whole list at once. To go in
  `docs/backlog.md`, and to be done before old gazettes are brought in.
- Tracking what was given to the customer.

## Acceptance

1. Published opens on Pages to make, with only applicants whose pages aren't made.
2. Both views are grouped by issue, highest number first, with the right counts. The example in section 1 holds.
3. History: two sections open, 10 issues shown, Show more adds 10. No other view or tab has Show more.
4. A heading's button makes pages for exactly those in that section, in either view.
5. In History, pages can be made again for ticked applicants across issues.
6. After making, those applicants move to History with the date. Problems stay. Cancel changes nothing.
7. Files saved but not recorded: the message says so, and Mark as made works.
8. Mark as made asks first; Move to Pages to make undoes it.
9. Search finds an applicant in a closed issue and in one behind Show more, and offers matches in the other view.
10. Another computer sees who is made after loading the list.
11. The website shows both views without making pages. On a phone nothing goes off the side.
12. Coming back from an application keeps the view, open sections, Show more and scroll position.
