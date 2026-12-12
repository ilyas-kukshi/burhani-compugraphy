# Spec 0009: Edit an applicant until the portal has it

Status: **approved** (2026-12-12; the owner pre-approved spec, plan, build, merge and release)
Workflow: spec → plan → build (tests first)
Changes: spec 0002 (editing), spec 0001 (dashboard rows).

## Purpose

An applicant made from a handwritten form can't be opened again once its details are complete: the
dashboard only offers "Edit details" while something is missing (forms generated here reach the page
through "Generate again"). The owner wants to edit in every stage before the application is on the
portal.

## Rule

**Details can be edited until the portal has created the application**, that is, while the applicant
has no application ID: Preparing, Ready to submit, and Needs fix before an ID was saved.

Also read-only: Needs fix "Check portal" (the app couldn't tell whether the portal created it) until
the operator settles it, because it may already be there.

Once the portal has the application (Submitted, Paid, or Needs fix after the ID was saved), the details
are read-only. Retry and Pay continue the saved application on the portal and never type the details
again, so a change in the app would not reach the portal. The page says so: "Created on the portal as
<ID>. The app doesn't change details on the portal, so they're read-only here. Use Open on portal to
see it there."

Today the server accepts edits in every stage. After this spec it refuses an edit once there's an
application ID: "This application is already on the portal (<ID>); its details can't be changed here."

Everything else about an edit is unchanged:
- A Ready to submit applicant whose edit leaves something missing goes back to Preparing.
- A generated form that no longer matches is reported as needing to be generated again.
- A Needs fix "edit details" or "choose village" goes back where it came from once fixed.

## Dashboard

- **Every row's names open the applicant** (`#/applicants/<id>`): editable or read-only per the rule.
- **Preparing**: the checklist's Details item always has an action: "Edit details" while something is
  missing, "Edit" once complete.
- **Ready to submit** and **Needs fix** (no ID yet): an **Edit** button in the row's actions, unless the
  row's own next step already is "Edit details" or "Choose village".
- Submitted and Paid rows have no Edit button; their names open the read-only page.

## Applicant page

- Editable: as today (title "Edit applicant").
- Read-only: title "Applicant"; every field shown but disabled; no Save or Generate buttons; the note
  above; Back to dashboard.

## Acceptance

1. A complete handwritten applicant in Preparing has "Edit" on its Details item; it opens the page and
   saves.
2. Ready to submit and Needs fix (no ID) rows have Edit; edits save with the existing stage rules.
3. Clicking a row's names opens the applicant in every stage.
4. With an application ID (Submitted, Paid, Needs fix after creation): page read-only with the note;
   no Edit button; the server and the sample client refuse an edit with the message above.
