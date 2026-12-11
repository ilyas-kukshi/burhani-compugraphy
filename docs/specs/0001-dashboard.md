# Spec 0001: Main dashboard (Gazette change of name)

Status: **approved, revision 4** (2026-12-11)
Workflow: spec → plan → build (tests first)

Revision 4 (agreed while specifying 0002):
- **Details entered and Awaiting documents merge into one stage, "Preparing".** Generating the form is a
  helper, not a requirement (handwritten and agent forms never need it). Each Preparing row shows a
  checklist: Details, Application form (only for forms generated here), Documents.
- Tabs: `Needs fix · Preparing · Ready to submit · Submitted · Paid`.

Revision 3 (after reviewing revision 2):
- **No All tab.** **Needs fix is the first tab and the one the dashboard opens on**, so blocked applicants
  get attention first without a separate panel taking space. If nothing needs fixing, it opens on the
  first stage that has applicants.
- **Needs attention strip removed.** Needs fix rows in the list show their reason and fix action.
- **Search looks across all stages** (a note says so), since there is no All tab.

Revision 2 (after reviewing the first build):
- Names are labelled **Old name / New name** (was "hitherto / hereafter").
- **Approved stage removed.** Submitted applications are paid directly. No approve tick.
- **Ready to pay panel removed.** Payment is per application, from the list.
- **Submit to portal**: tick applicants in Ready to submit, then a primary "Submit to portal (n)" button, then a confirmation.
- **Needs attention** is collapsible: collapsed by default, expanded automatically when an application newly moves into Needs fix.
- The stage bar reads like tabs: **stage name (count)**, starting with **All (n)**.

## Purpose

One screen that answers **"what needs me right now?"** for the Gazette change-of-name work: where every
applicant is, what is blocked and why, and what is ready to submit or pay.

Users: the owner and a couple of staff at Burhani Compugraphy, daily, on the website or the desktop app.
Interface language: English only. No branding (no logo or brand colours). Wording stays plain.

## Stages

Every applicant is in exactly one stage. Stages 1–4 are a sequence; *Needs fix* sits beside it.

| # | Stage | Meaning | Moves on when |
|---|---|---|---|
| 1 | Preparing | Being made ready: details entered (possibly incomplete), the form generated if it's made here, the documents folder linked and checked (desktop). | Details are complete **and** the documents pass their checks (automatic). Generating the form is not a condition. |
| 2 | Ready to submit | Checked and waiting to be submitted to the portal. | The operator submits it and the automation saves the application ID (automatic) |
| 3 | Submitted | On the portal, unpaid. The operator reviews it (and edits if needed) and pays. | Payment completes |
| 4 | Paid | Done; receipt saved. | n/a |
| n/a | Needs fix | Blocked at any stage: a check failed, the automation failed, a saved location is no longer on the portal, or the operator flagged it. Each has a reason. | The problem is fixed (returns to the stage it left) |

## Batches

- A **batch** is a group of applicants submitted to the portal together. Each submission gets a batch
  named by date (`Batch 11 Dec`; a second submission that day becomes `Batch 11 Dec (2)`).
- Applicants that have not been submitted yet have no batch.
- A selector at the top shows `All applicants`, then batches newest first with their applicant counts.
  Choosing a batch scopes the stage tabs and the applicant list to that batch.

## Layout

```
┌────────────┬──────────────────────────────────────────────────────────────┐
│ Burhani    │ Gazette: change of name                      [New applicant] │
│ Compugraphy│ All applicants · Batch 11 Dec 8 · Batch 4 Dec 7              │
│            │ Needs fix (6) | Preparing (7) | Ready to submit (2) |        │
│ ▸ Gazette: │ Submitted (6) | Paid (7)                                     │
│   change   ├──────────────────────────────────────────────────────────────┤
│   of name  │                                                              │
│ Settings   │ Applicants  [search name or ID]  source ▾                    │
│            │  ☐ ROHAN SANJAY PATIL / ROHIT SANJAY PATIL   Ready to submit │
│            │  2 selected            [Submit to portal (2)]  [Clear]       │
└────────────┴──────────────────────────────────────────────────────────────┘
```

### Sections

1. **Header**: feature name, **New applicant** (primary action), batch selector.
2. **Stage tabs**: `Needs fix (n)` first, then the four stages in order, each as **stage name (count)**.
   Exactly one tab is selected. The dashboard opens on **Needs fix**; if nothing needs fixing, on the
   first stage that has applicants (Preparing if none). Selecting a tab filters the applicant list
   to that stage. Needs fix is highlighted in amber only when its count is above zero. Changing batch
   re-applies the same opening rule.
3. **Needs fix rows**: each shows its reason in plain language under the name and one direct action. Examples:
   - "Signature missing on the application form scan" → Replace scan
   - "Address is 112 characters; the portal allows 100" → Edit details
   - "Village unclear: Airoli or Koparkhairne" → Choose village
   - "Portal filling stopped: upload page didn't load" → Retry
4. **Applicants list**: search by name (old or new) or application ID. **While searching, results come
   from all stages** (shown with "Searching all stages"); clearing the search returns to the selected
   tab. Filter by source
   (Generated form, Handwritten form, Agent typed form). Each row shows the old and new name, source,
   stage, application ID (once submitted), last updated, and the next action for its stage:
   Preparing → its checklist (below) · Ready to submit → checkbox · Submitted → Pay · Paid → Receipt ·
   Needs fix → the fix action (its reason shown under the name).
   **Preparing checklist**, each item with its status and action:
   - *Details*: complete ✓, or "*n* missing" → Edit details
   - *Application form* (only for "Generate it here"): Generate form, or Generated ✓ (Generate again)
   - *Documents*: Link folder (desktop), then "*n* of *m* checked ✓" or what's missing
5. **Submit to portal** (desktop): Ready to submit rows have a checkbox; a "select all ready" checkbox
   selects every Ready to submit applicant currently shown. When at least one is selected, a bar shows
   "*n* selected" with **Submit to portal (n)** (primary) and Clear. Submit opens a **confirmation**
   listing the selected applicants and reminding that the portal must be logged in; it can't be
   confirmed while not logged in (offers Log in instead). Confirming hands the selection to the
   automation (built in its own spec).
6. **Desktop-only strip**: portal session status (Logged in / Not logged in → Log in) and, while
   running, progress ("Filling 7 of 12").

### Website vs desktop

| | Website | Desktop |
|---|---|---|
| View dashboard, add/edit details, generate form | Yes | Yes |
| Link folder, submit to portal, pay, receipts, portal session strip | No (explained in place) | Yes |

On the website, the Documents checklist item shows its status but "Link folder in the desktop app" instead of the button.

### States

- **No applicants**: "Add your first applicant" + New applicant.
- **Backend waking up** (Render free tier, ~1 min): "Connecting…", never a blank or broken page.
- **Backend unreachable** after the wait: "Can't reach the server. Check the connection and try again." + Retry.

## Visual direction

The signature element is the **old name → new name pair**: the old name small and quiet, the new
name (the one being published) set strong. Everything else stays quiet.

- Colour: Paper `#F6F7F9`, Ink `#1D2535`, Stamp violet `#5A3E9E` (actions), Amber `#B7791F`
  (needs fix), Green `#2F7D5B` (paid), Rule `#D9DDE4`.
- Type: **Anek Latin**. Its width axis lets long names narrow slightly instead of wrapping.
  Tabular figures; application IDs grouped for reading (`26517 41652 23960 0444521`).
- Layout: left sidebar of automations (only Gazette for now), left-aligned content.
- Quality floor: responsive down to mobile, visible keyboard focus, reduced motion respected,
  WCAG AA contrast.

## Data

The backend doesn't exist yet. The dashboard reads through types in `@bc/contracts` from an API
client interface; a mock implementation with realistic sample data is used until the backend is built.
Swapping to the real API must not require UI changes.

## Acceptance criteria (each becomes a test first)

Logic (in `@bc/core`, pure functions):
1. Stage counts equal the number of applicants in each stage, for the selected batch or all.
2. Opening tab: Needs fix when it has applicants, otherwise the first stage in order that has
   applicants, otherwise Preparing.
3. Search matches old name, new name (case-insensitive, any part) and application ID (ignoring spaces),
   across all stages: a non-blank search ignores the selected stage.
4. Stage, source and batch filters combine (AND).
5. Each stage maps to the correct next action (Submitted → Pay; Needs fix → its fix action).
6. Only Ready to submit applicants can be selected for submission; "select all" selects exactly the
   shown Ready to submit applicants; selections no longer shown or no longer ready are dropped.
7. Batch naming: first submission on a date is `Batch <d Mon>`; later ones that day append ` (2)`, ` (3)`.
8. Application IDs are formatted in groups (5-5-5-rest) for display and searchable with or without spaces.

UI (component tests):
9. Stage tabs render Needs fix first then the four stages as "name (count)", with no All tab; Needs fix
   is selected on open; selecting a tab filters the list; arrow keys move between tabs.
15. Preparing rows show the checklist (details, form only for "Generate it here", documents) with the
    right status and action per item, on website and desktop.
10. Needs fix rows show their reason and fix action; there is no separate Needs attention panel.
11. Website hides desktop-only actions (submit, pay, link folder, receipts) and explains in place.
12. Empty, connecting and unreachable states render the specified copy.
13. Submit to portal: ticking shows "Submit to portal (n)"; it asks for confirmation, can't confirm while
    logged out, and only on confirm passes the selected applicants on.
14. Searching shows matches from every stage with "Searching all stages"; clearing returns to the tab.

## Out of scope (later)

- Adding many applicants at once from a parent folder, and a quick-entry queue for handwritten forms.
- Board (kanban) view.
- Religion and DOB change.
- Per-staff assignment and reporting.
- What happens after confirming Submit to portal (automation spec) and after Pay (payment spec).
