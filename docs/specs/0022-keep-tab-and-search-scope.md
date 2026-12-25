# Spec 0022: Back keeps your tab, and search says where it looks

Status: **draft**, waiting for approval. The design was agreed on 2026-12-25.
Workflow: spec → plan → build (tests first)
Changes: spec 0001 (opening tab, search) and spec 0002 (where Save returns to). Website and desktop app.

## Why

- Coming back from an application always lands on Needs fix when anything is there, whichever tab it was opened from.
- Typing in the search box searches every tab, with only a small note saying so.

## 1. The list remembers where you were

- **First opening** of the app: Needs fix if it has applicants, otherwise the first tab that has any (as now).
- **Coming back** from an application, its documents, People, Settings or the Archived list, or after the Check portal
  window reloads the list: the same tab, search, search scope, batch, source filter and scroll position.
- It stays on that tab even if the tab is now empty. With no search or source filter on, an empty tab says
  "Nothing in Needs fix." (the tab's name), without the "Clear search and filters" button.
- Remembered only while the app is open. Closing it, reloading the page or signing out starts afresh.
- Choosing another batch still picks the opening tab for that batch, as now.
- Ticked applicants are not remembered.

**After Save** (also after generating a form, archiving or restoring on the application's page):

- An existing applicant: the same tab you came from, with the message. If the applicant is now in a different tab, the
  message adds it: "Saved ROHAN SANJAY PATIL. Now in Preparing."
- A new applicant: the tab it was added to, as now. Search, source filter and batch are cleared so it can be seen.

## 2. Search scope

A switch beside the search box, always visible: **Search in** `Submitted only` | `All stages`.

- The first button carries the current tab's name. It is the default when the app opens.
- The box's hint says the same: "Search in Submitted" or "Search all stages".
- While searching, a line above the list gives the result: "1 found in Submitted" or "3 found in all stages".
- Searching one tab, with matches in others: a button below the list, "2 more in other stages. Show all", switches to
  All stages. It also appears when the tab itself has no match.
- Clicking a tab switches back to that tab only and keeps the typed text.
- While searching all stages, the tabs are greyed as now. The "Searching all stages" note goes; the switch replaces it.
- Both choices stay inside the selected batch and source filter, and the "more" count does too.
- What is searched doesn't change: old name, new name, Sr. No. and application number.
- On a phone the switch goes on its own line under the search box.

## Acceptance

1. First opening: Needs fix when it has applicants.
2. From Submitted, open an applicant and go back: Submitted. The same from Documents, People and Settings.
3. A search, scope, batch, source filter and scroll position are still there after going back.
4. Edit from Needs fix and Save so that it moves: still on Needs fix, and the message names the new tab.
5. Save without a move: the message doesn't name a tab.
6. Save a new applicant: opens its tab, with search and filters cleared.
7. Going back to a tab that is now empty stays there and says "Nothing in …".
8. Signing out and in again starts afresh.
9. With "Submitted only", a search shows only Submitted applicants; "All stages" shows every match.
10. Matches elsewhere show the "more in other stages" button with the right count; pressing it shows them all.
11. Clicking a tab while on All stages searches that tab only, with the text kept.
12. The switch works with the keyboard, and a screen reader hears which choice is on.
