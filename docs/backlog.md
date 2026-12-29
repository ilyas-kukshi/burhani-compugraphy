# Backlog

Work agreed on but not scheduled yet. Each item becomes a spec when we pick it up.

## File a new application after a DGPS rejection (decided 29 Dec 2026)

A rejected application can't be revived; a new one has to be filed and paid for. Tested 21 to 29 Dec 2026: see
"After a DGPS rejection" in `docs/portals/gazette-name-change.md`. This replaces the earlier idea of updating the
same application.

To do: a way out of Needs fix for rejected applicants that files a new application from the same details, with
corrected documents. Screens being discussed.

## Signature check that works on real forms (made optional on 21 Dec 2026, spec 0015)

On real forms the check almost never finds the signatures. Likely causes: the printed frame isn't found, or the
scan's shape doesn't match the blank form (phone photos, cropped scans), so every box comes out unclear.

To do: run the check on the forms in a few applicants' folders on Ilyas's Mac (needs access to that folder),
note which step fails for each, look at where the app places the boxes, fix that step, and make the check
required again once it's reliable.

## Load older gazette issues only when needed (25 Dec 2026, spec 0023)

The list still loads every applicant at once. Fine for hundreds; it slows down in the thousands. Load Published
and the working stages at once, and History by issue when a section is opened or searched. Do this before old gazettes are
brought in.
