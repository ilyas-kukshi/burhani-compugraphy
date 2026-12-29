# Backlog

Work agreed on but not scheduled yet. Each item becomes a spec when we pick it up.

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
