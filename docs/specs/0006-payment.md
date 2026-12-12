# Spec 0006: Paying, and receipts

Status: **draft, questions answered** (2026-12-12)
Workflow: spec → plan → build (tests first)
Depends on: spec 0005 (Submitted applicants with their application ID; the portal window and login).
Portal facts: `docs/portals/gazette-name-change.md` (payment summary, gateway).

## Purpose

Take **Submitted** applicants (on the portal, unpaid) to **Paid**: get each to the portal's payment
page, let the operator pay, confirm the payment from the portal itself, and keep the receipt. Paid is the
last stage.

**The operator pays; the app never does.** It never chooses a bank account, approves a payment or types
anything into the payment gateway. It brings the right page up, waits, and checks the result.

## Decided (12 Dec 2026)

- **The app goes as far as the UPI QR code**, so the operator only scans it and approves on their phone.
  The app never approves anything: no money moves until the operator approves in their UPI app.
- **Pay on each row** only (no "pay several in a row" for now).
- **Receipts** saved in the applicant's folder as `receipt-<application ID>.pdf`.

## What the portal does (notes of 11–12 Dec 2026)

- Each application has its own payment: ₹500 department fee (plus whatever the gateway adds), from the
  application's **payment summary** → "Proceed To Payment" → the state payment gateway → the bank's page
  (e.g. UPI QR). Paying one doesn't pay the others.
- An attempt that isn't completed doesn't block trying again (each attempt is a new order).
- Aaple Sarkar's logged-in home lists every application with **Payment Date**, **Current Status** and a
  **Payment Receipt → Download** link. That list is how the app knows an application is paid, whatever
  happened in the payment window.

## Paying (desktop, needs `applicants.pay`)

From a Submitted row, **Pay**:
1. The portal window opens (visible) on that application's payment summary, reopened by its ID. The app
   checks the page shows the same application ID and the fee, and clicks **Proceed To Payment**.
2. The app goes on through the gateway to the **UPI QR code**, the way it's done by hand (notes of 11 Dec):
   Net Banking → "Pay Gov India (All banks)" → confirm → BillDesk → UPI → **Show QR**. Buttons are found by
   their text, since the gateway's layout changes between visits. The window then shows the QR; the strip
   says "Scan the QR to pay ₹500 for ANITA SHAH (application 2651…). It expires in 5 minutes." with
   **I've paid**, **Show a new QR** and **Cancel**.
   - If any gateway step isn't where expected, the app stops there and leaves the window with the
     operator: "Choose UPI and show the QR in the portal window, then pay." Nothing is lost.
   - The QR expires after 5 minutes: **Show a new QR** starts a fresh attempt (each attempt is a new
     order; an unpaid one blocks nothing).
   The operator scans and approves on their phone.
3. When the window comes back to the portal (or the operator clicks **I've paid**), the app checks
   Aaple Sarkar's list for that application ID:
   - **Paid** (a payment date is shown): saves the receipt (below), the applicant moves to **Paid**, and the
     window hides. "Paid: receipt saved".
   - **Not paid yet**: "The portal doesn't show this payment yet" with **Check again** and **Try paying
     again**. Nothing changes. (Payments can take a few minutes to show.)
4. **Cancel** closes the payment and changes nothing.

**Check payments** (Submitted tab): reads Aaple Sarkar's list once and moves every Submitted applicant the
portal shows as paid to Paid, with its receipt. For payments made outside the app, or that showed late.

## Receipts

- Downloaded from the portal's own **Payment Receipt** link for that application, as the portal gives it.
- Saved **on this computer** (no files on the server, as always): into the applicant's linked documents
  folder as `receipt-<application ID>.pdf` (or the portal's file type). If the folder isn't linked here,
  into the app's own Receipts folder, and the row offers **Save receipt as…**.
- The server keeps only: paid date, amount and the payment reference shown by the portal, and who marked
  it.
- **Paid** rows show **Receipt**: opens the saved file (desktop); if it isn't on this computer, downloads
  it again from the portal. The website shows the payment details and "Open the receipt in the desktop app".

## When something goes wrong

| What happened | Result |
|---|---|
| Not logged in to Aaple Sarkar | Pay asks to log in first (as Submit does) |
| The payment summary shows a different ID, or no fee | Doesn't proceed: "The portal showed a different application; nothing was paid." The row stays Submitted. |
| The gateway or bank page fails / the operator closes it | Stays Submitted; Try paying again |
| Paid on the portal, but the receipt couldn't be downloaded | Moves to Paid (the portal says it's paid); the row shows **Get receipt** to try again |
| The portal shows the application as paid twice / a second attempt after paying | Never offered: Pay checks the list first and moves already-paid applicants straight to Paid |

## Acceptance criteria (each becomes a test first; a fake gateway in the fake portal)

Rules: 1. "paid" read from the portal's list (payment date present) for the right application ID only.
2. Stage changes: Submitted → Paid only with a payment date from the portal; never back.
Desktop and fake portal:
3. Pay opens the right payment summary by ID, checks ID and fee, goes through the gateway to the QR
   (finding buttons by text, in a changed layout too), and stops at the QR; a missing step stops there
   with the window left to the operator. It never clicks anything that approves a payment.
4. After the fake payment completes, the app confirms from the list, saves the receipt into the linked
   folder, reports Paid with date, amount and reference.
5. Not paid yet → nothing changes; Check again later finds it.
6. Show a new QR starts a fresh attempt; Cancel changes nothing.
7. Check payments moves only the paid ones, with receipts.
8. An already-paid application is never sent to the gateway again.
Backend: 9. the paid event with `applicants.pay`; payment details stored; contract suites.
With you: 10. pay one real application (₹500) on your Mac; see it move to Paid with its receipt.

## Out of scope

- Paying several applications in one gateway payment (the portal doesn't offer it).
- Refunds, failed-payment follow-up with the department.
- Anything after Paid (gazette publication tracking) — a later spec if wanted.
