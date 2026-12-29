# Backlog

Work agreed on but not scheduled yet. Each item becomes a spec when we pick it up.

## Resubmit DGPS-rejected applications (testing since 21 Dec 2026)

Fix in place from Needs fix (edit details, link the folder again), then one button that re-checks the
documents and moves the applicant to Ready to submit as "Resubmit to DGPS". Submit updates the same
application ID, replacing all documents; afterwards the applicant returns to Paid, "Resubmitted, waiting
for DGPS".

Tried for real on 21 Dec 2026, with Ilyas, on the application ending 379050 (paid 12 Dec, rejected for
"Document not seen properly and readable"):

1. The gazette site opens the rejected application for editing (`IsUpdate=True`, same ID); saved unchanged.
2. The documents page is empty: the whole set has to be uploaded again (JPG or PDF). The first Upload was refused
   with "The width of the photograph should be 160 pixels" although the photo was 160 x 210; pressing Upload
   again with the same files worked.
3. The payment summary shows 500.00 and Proceed To Payment, as for a new application.
4. The gateway then says "Payment has already made" with the 12 Dec transaction (`ResendPayment.aspx`). Continue
   returns to the same pay slip. No second fee.

Open question: whether DGPS looks at it again. Right afterwards, and still on 22 Dec, its status page said
rejected, with the same reason.

The test: 379050 stays as it is, and a new application is filed for the same customer so they aren't kept
waiting. Compare the two over the next few days.

- 379050 changes to in process or approved: resubmitting works; build the flow above, with no fee.
- 379050 still rejected after a few days: plan a different flow (most likely a new application with the details
  copied over).

The app's daily check skips Needs fix, so 379050 has to be looked up by hand (View on DGPS) until this is settled.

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
