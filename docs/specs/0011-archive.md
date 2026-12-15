# Spec 0011: Archive an applicant (soft delete), restored by an Owner

Status: **approved** (2026-12-15)
Workflow: spec → plan → build (tests first)
Changes: spec 0001 (dashboard), spec 0003 (permissions).

## Purpose

Mistaken, duplicate or abandoned applicants (and test entries) clutter the dashboard. Staff should be
able to remove one from view, without losing it: nothing is ever deleted, and an Owner can bring it back.

## What archiving is

- A mark on the applicant (who archived it, when, and an optional reason), **not a stage**. Its stage,
  details, documents link, portal record and history stay exactly as they were.
- **Restore** removes the mark: the applicant is back where it was, in the same stage.
- Nothing is deleted from the server, the linked folder on the computer, or the portal.

## Who

| | Owner | Staff |
|---|---|---|
| Archive | any applicant | applicants they may edit (spec 0003 scope) |
| See archived applicants | yes | no |
| Restore | yes | no |

New permissions `applicants.archive` (Owner all, Staff as for editing) and `applicants.restore` (Owner).

## Archiving

- **Archive** on the applicant's page and in each row's actions (less prominent than the main action).
- A confirmation names the applicant and, where it matters, what archiving doesn't do:
  - Submitted, not paid: "It stays on the portal as 26519 … (not paid). Archiving only hides it here."
  - Paid: "It's paid on the portal; archiving only hides it here."
  - Optional reason (a short line, e.g. "duplicate", "customer cancelled").
- Not while the desktop app is submitting or paying it ("Wait for the submission to finish").

## While archived

- Not in any tab, count, search, the Submit selection, Check payments or the automatic payment checks.
- Read-only: no edits, documents, Submit, Change, Pay.
- The duplicate warning for a new applicant doesn't count archived ones.

## Owners: the Archived list

- An **Archived (N)** link under the stage tabs, for Owners only, opens the archived applicants: names,
  stage it was in, who archived it and when, the reason, and **Restore**.
- Restore → the applicant reappears in its stage; a note says so ("RAVI KUMAR VERMA is back in Submitted").

## Acceptance

1. Staff archive an applicant they may edit; it disappears from tabs, counts, search and selections.
2. Staff can't see the Archived list or restore; the server refuses both.
3. An Owner sees Archived (N), opens it, restores; the applicant is back in the same stage, unchanged.
4. Archived applicants aren't submitted, checked for payment, edited, or counted as duplicates.
5. The confirmation for Submitted-unpaid and Paid applicants says the portal is unaffected.
6. Nothing is deleted anywhere: archive → restore leaves the applicant identical apart from its history.
