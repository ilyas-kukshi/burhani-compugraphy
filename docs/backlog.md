# Backlog

Work agreed on but not scheduled yet. Each item becomes a spec when we pick it up.

## Resubmit DGPS-rejected applications (on hold since 21 Dec 2026)

Fix in place from Needs fix (edit details, link the folder again), then one button that re-checks the
documents and moves the applicant to Ready to submit as "Resubmit to DGPS". Submit updates the same
application ID, replacing all documents; afterwards the applicant returns to Paid, "Resubmitted, waiting
for DGPS".

Open question: whether the portal asks for the ₹500 fee again. Checked on 20 Dec, application ending 379050:
the pay slip still shows the 12 Dec payment and nothing mentions a refund; the gazette site still opens the
application for editing. Only pressing Continue after replacing the documents will tell. If it asks for the fee,
Needs fix should instead lead to "Start a new application" with the details copied over. The first real try
is to be done with Ilyas watching.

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
