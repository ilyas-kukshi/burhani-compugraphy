# Spec 0001: Main dashboard (Gazette change of name)

Status: **draft, awaiting approval**
Workflow: spec → plan → build (tests first)

## Purpose

One screen that answers **"what needs me right now?"** for the Gazette change-of-name work: where every
applicant is, what is blocked and why, and what is ready to submit, approve or pay.

Users: the owner and a couple of staff at Burhani Compugraphy, daily, on the website or the desktop app.
Interface language: English only. No branding (no logo or brand colours).

## Stages

Every applicant is in exactly one stage. Stages 1–6 are a sequence; *Needs fix* sits beside it.

| # | Stage | Meaning | Moves on when |
|---|---|---|---|
| 1 | Details entered | Applicant details saved. The application form can be generated and printed. | Details are complete (automatic) |
| 2 | Awaiting documents | Waiting for the applicant's folder to be linked (desktop) and to pass checks. | A folder is linked and all document checks pass (automatic) |
| 3 | Ready to submit | Checked and queued for the portal. The operator selects applicants and runs the automation. | Automation finishes and the application ID is saved (automatic) |
| 4 | Submitted | On the portal, unpaid. The operator reviews each one and edits if needed. | The operator ticks **Approve** on the applicant |
| 5 | Approved | Reviewed and ready to pay. | Payment completes |
| 6 | Paid | Done; receipt saved. | n/a |
| n/a | Needs fix | Blocked at any stage: a check failed, the automation failed, or the operator flagged it. Each has a reason. | The problem is fixed (returns to the stage it left) |

Un-approving an applicant (unticking) moves it from Approved back to Submitted.
An applicant can be flagged from Submitted or Approved to Needs fix with a reason.

## Batches

- A **batch** is a group of applicants run through the automation together. When the operator runs
  the automation on a selection, those applicants get a batch named by date (`Batch 11 Dec`; a second
  run that day becomes `Batch 11 Dec (2)`).
- Applicants that have not been run yet have no batch.
- A selector at the top shows `All`, then batches newest first with their applicant counts. Choosing a
  batch scopes the pipeline, Needs attention, Ready to pay and the applicant list to that batch.

## Layout

```
┌────────────┬──────────────────────────────────────────────────────────────┐
│ Burhani    │ Gazette: change of name                      [New applicant] │
│ Compugraphy│ All · Batch 11 Dec (18) · Batch 4 Dec (22)                   │
│            │ Details ─ Awaiting docs ─ Ready ─ Submitted ─ Approved ─ Paid│
│ ▸ Gazette: │    4           3            2        4           2       41  │
│   change   │                          └ Needs fix 2                       │
│   of name  ├────────────────────────────────────────┬─────────────────────┤
│            │ Needs attention                        │ Ready to pay        │
│            │  RAVI KUMAR SHARMA → RAVI K. VERMA     │ 2 approved · ₹1,000 │
│            │  Signature missing on scan   [Replace] │ [Pay all approved]  │
│ Settings   ├────────────────────────────────────────┴─────────────────────┤
│            │ Applicants   [search name or ID]  stage ▾  source ▾          │
│            │  hitherto  RAVI KUMAR SHARMA                                 │
│            │  hereafter RAVI K. VERMA   Submitted · 26517 41652 …  [Review]│
└────────────┴──────────────────────────────────────────────────────────────┘
```

### Sections

1. **Header**: feature name, **New applicant** (primary action), batch selector.
2. **Pipeline**: the six stages as one connected rail with counts; *Needs fix* attached below it.
   Clicking a stage filters the applicant list to that stage (clicking again clears it).
3. **Needs attention**: every applicant in *Needs fix*, each with its reason in plain language and one
   direct action. Examples:
   - "Signature missing on the application form scan" → Replace scan
   - "Address is 112 characters; the portal allows 100" → Edit address
   - "Village unclear: Airoli or Koparkhairne" → Choose village
   - "Portal filling stopped: upload page didn't load" → Retry
   Empty state: "Nothing needs fixing."
4. **Ready to pay**: number of Approved applicants and their total (₹500 each, from the portal fee),
   and **Pay all approved**. On the website the button is replaced by "Payment runs in the desktop app."
   Empty state: "Nothing approved yet. Approve submitted applications to pay them here."
5. **Applicants list**: search by name (old or new) or application ID; filter by stage and by source
   (Generated form, Handwritten form, Agent typed form). Each row shows the old → new name pair,
   source, stage, application ID (once submitted), last updated, and the next action for its stage:
   Details entered → Generate form · Awaiting documents → Link folder · Ready to submit → (select for run) ·
   Submitted → Review / Approve · Approved → Pay · Paid → Receipt · Needs fix → the fix action.
6. **Desktop-only strip**: portal session status (Logged in / Not logged in → Log in) and, while
   running, batch progress ("Filling 7 of 12").

### Website vs desktop

| | Website | Desktop |
|---|---|---|
| View dashboard, add/edit details, generate form | Yes | Yes |
| Link folder, run automation, pay, portal session strip | No (explained in place) | Yes |

### States

- **No applicants**: "Add your first applicant" + New applicant.
- **Backend waking up** (Render free tier, ~1 min): "Connecting…" with the last known data if cached,
  never a blank or broken page.
- **Backend unreachable** after the wait: "Can't reach the server. Check the connection and try again." + Retry.

## Visual direction

The signature element is the **old name → new name pair**, set like the Gazette notice wording
("hitherto known as … hereafter known as …"). Everything else stays quiet.

- Colour: Paper `#F6F7F9`, Ink `#1D2535`, Stamp violet `#5A3E9E` (actions), Amber `#B7791F`
  (needs fix), Green `#2F7D5B` (paid), Rule `#D9DDE4`.
- Type: **Anek Latin**. Its width axis lets long names narrow slightly instead of wrapping.
  Tabular figures; application IDs grouped for reading (`26517 41652 23960 0444521`).
- Layout: left sidebar of automations (only Gazette for now), left-aligned content, the pipeline as
  one connected rail, not separate stat cards.
- Quality floor: responsive down to mobile (sidebar collapses), visible keyboard focus, reduced
  motion respected, WCAG AA contrast.

## Data

The backend doesn't exist yet. The dashboard reads through types in `@bc/contracts` from an API
client interface; a mock implementation with realistic sample data is used until the backend is built.
Swapping to the real API must not require UI changes.

## Acceptance criteria (each becomes a test first)

Logic (in `@bc/core`, pure functions):
1. Stage counts equal the number of applicants in each stage, for the selected batch or all.
2. Needs attention lists exactly the applicants in *Needs fix*, each with its reason and action.
3. Ready to pay count and total cover exactly the Approved applicants (₹500 each) in scope.
4. Search matches old name, new name (case-insensitive, any part) and application ID (ignoring spaces).
5. Stage, source and batch filters combine (AND); clicking a selected stage clears it.
6. Each stage maps to the correct next action.
7. Approve moves Submitted → Approved; unapprove moves it back; nothing else is approvable.
8. Batch naming: first run on a date is `Batch <d Mon>`; later runs that day append ` (2)`, ` (3)`.
9. Application IDs are formatted in groups (5-5-5-rest) for display and searchable with or without spaces.

UI (component tests):
10. Pipeline renders all six stages plus Needs fix with counts; clicking filters the list.
11. Website build hides desktop-only actions and shows the in-place explanation instead.
12. Empty, connecting and unreachable states render the specified copy.

## Out of scope (later)

- Adding many applicants at once from a parent folder, and a quick-entry queue for handwritten forms.
- Board (kanban) view.
- Religion and DOB change.
- Per-staff assignment and reporting.
