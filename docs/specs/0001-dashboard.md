# Spec 0001: Main dashboard (Gazette change of name)

Status: **approved, revision 2** (2026-12-11)
Workflow: spec → plan → build (tests first)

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

Every applicant is in exactly one stage. Stages 1–5 are a sequence; *Needs fix* sits beside it.

| # | Stage | Meaning | Moves on when |
|---|---|---|---|
| 1 | Details entered | Applicant details saved. The application form can be generated and printed. | Details are complete (automatic) |
| 2 | Awaiting documents | Waiting for the applicant's folder to be linked (desktop) and to pass checks. | A folder is linked and all document checks pass (automatic) |
| 3 | Ready to submit | Checked and waiting to be submitted to the portal. | The operator submits it to the portal and the automation saves the application ID (automatic) |
| 4 | Submitted | On the portal, unpaid. The operator reviews it (and edits if needed) and pays. | Payment completes |
| 5 | Paid | Done; receipt saved. | n/a |
| n/a | Needs fix | Blocked at any stage: a check failed, the automation failed, or the operator flagged it. Each has a reason. | The problem is fixed (returns to the stage it left) |

## Batches

- A **batch** is a group of applicants submitted to the portal together. Each submission gets a batch
  named by date (`Batch 11 Dec`; a second submission that day becomes `Batch 11 Dec (2)`).
- Applicants that have not been submitted yet have no batch.
- A selector at the top shows `All applicants`, then batches newest first with their applicant counts.
  Choosing a batch scopes the stage tabs, Needs attention and the applicant list to that batch.

## Layout

```
┌────────────┬──────────────────────────────────────────────────────────────┐
│ Burhani    │ Gazette: change of name                      [New applicant] │
│ Compugraphy│ All applicants · Batch 11 Dec 8 · Batch 4 Dec 7              │
│            │ All (26) | Details entered (4) | Awaiting documents (3) |    │
│ ▸ Gazette: │ Ready to submit (2) | Submitted (6) | Paid (7) | Needs fix (6)│
│   change   ├──────────────────────────────────────────────────────────────┤
│   of name  │ ▸ 6 applicants need fixing                           [Show]  │
│            ├──────────────────────────────────────────────────────────────┤
│ Settings   │ Applicants  [search name or ID]  source ▾                    │
│            │  ☐ ROHAN SANJAY PATIL / ROHIT SANJAY PATIL   Ready to submit │
│            │  2 selected            [Submit to portal (2)]  [Clear]       │
└────────────┴──────────────────────────────────────────────────────────────┘
```

### Sections

1. **Header**: feature name, **New applicant** (primary action), batch selector.
2. **Stage tabs**: `All (n)`, then the five stages in order, then `Needs fix (n)`, each as
   **stage name (count)**. Exactly one tab is selected (All by default); selecting a tab filters the
   applicant list to that stage. Needs fix is highlighted in amber only when its count is above zero.
3. **Needs attention** (collapsible): every applicant in *Needs fix*, each with its reason in plain
   language and one direct action. Examples:
   - "Signature missing on the application form scan" → Replace scan
   - "Address is 112 characters; the portal allows 100" → Edit details
   - "Village unclear: Airoli or Koparkhairne" → Choose village
   - "Portal filling stopped: upload page didn't load" → Retry
   Collapsed it is one line: "*n* applicants need fixing" with Show. It is **collapsed by default** and
   **expands automatically when an applicant appears in Needs fix that this person hasn't seen there
   before** (remembered per browser/desktop app). Hidden entirely when nothing needs fixing.
4. **Applicants list**: search by name (old or new) or application ID; filter by source
   (Generated form, Handwritten form, Agent typed form). Each row shows the old and new name, source,
   stage, application ID (once submitted), last updated, and the next action for its stage:
   Details entered → Generate form · Awaiting documents → Link folder · Ready to submit → checkbox ·
   Submitted → Pay · Paid → Receipt · Needs fix → the fix action (its reason shown under the name).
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
1. Stage counts equal the number of applicants in each stage, for the selected batch or all; the
   All count is the total.
2. Needs attention lists exactly the applicants in *Needs fix*, longest-waiting first, each with its
   reason and action.
3. Needs attention opens automatically only when a Needs fix applicant hasn't been seen before;
   once shown, those applicants count as seen.
4. Search matches old name, new name (case-insensitive, any part) and application ID (ignoring spaces).
5. Stage, source and batch filters combine (AND); the All tab means no stage filter.
6. Each stage maps to the correct next action (Submitted → Pay).
7. Only Ready to submit applicants can be selected for submission; "select all" selects exactly the
   shown Ready to submit applicants; selections no longer shown or no longer ready are dropped.
8. Batch naming: first submission on a date is `Batch <d Mon>`; later ones that day append ` (2)`, ` (3)`.
9. Application IDs are formatted in groups (5-5-5-rest) for display and searchable with or without spaces.

UI (component tests):
10. Stage tabs render All, the five stages and Needs fix as "name (count)"; selecting one filters the list.
11. Website hides desktop-only actions (submit, pay, link folder, receipts) and explains in place.
12. Empty, connecting and unreachable states render the specified copy.
13. Submit to portal: ticking shows "Submit to portal (n)"; it asks for confirmation, can't confirm while
    logged out, and only on confirm passes the selected applicants on.
14. Needs attention is collapsed by default, expands automatically for newly seen Needs fix
    applicants, and toggles with Show/Hide.

## Out of scope (later)

- Adding many applicants at once from a parent folder, and a quick-entry queue for handwritten forms.
- Board (kanban) view.
- Religion and DOB change.
- Per-staff assignment and reporting.
- What happens after confirming Submit to portal (automation spec) and after Pay (payment spec).
