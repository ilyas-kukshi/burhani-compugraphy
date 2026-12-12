# Plan 0006: Paying, and receipts

Implements [spec 0006](../specs/0006-payment.md). Status: **approved** (2026-12-12).

## Approach in one paragraph

Same shape as spec 0005: portal steps in `@bc/automation` on the `PortalPage` interface, tested against
the fake portal (which gets a fake gateway and a payments list), run by the desktop app in its portal
window. "Paid" is only ever decided from Aaple Sarkar's own list (payment date for that application ID),
never from where the payment window ends up. The gateway is clicked through **by button text** up to the
UPI QR and no further; if a step isn't found the window is handed to the operator.

## Where each piece lives

```
packages/contracts   PaymentRecord {paidOn, amount?, reference?, recordedAt, recordedBy};
                     Applicant.payment?; RecordPaymentRequest; PortalPaymentRow (stays local);
                     PayView (strip state: opening | qr | manual | checking | not_yet | paid | failed)
packages/core        payments/history.ts  portal list rows → {applicationId, paidOn, status, receiptLink}
                                          (strict; only digits IDs; dates dd/mm/yyyy)         (AC 1)
                     payments/records.ts  Submitted → Paid with a portal date only; idempotent;
                                          never back                                          (AC 2, 9)
apps/backend         POST /applicants/:id/payment (applicants.pay), sample client, contract suites (AC 9)
packages/automation  payments/history.ts  read Aaple Sarkar's list (logged-in home)
                     payments/pay.ts      reopen by ID → payment summary (check ID + fee) →
                                          Proceed To Payment → Net Banking → Pay Gov India → confirm →
                                          BillDesk → UPI → Show QR; each step found by text, with a
                                          timeout; returns "qr" or "manual" (stopped where a step was
                                          missing); never anything past Show QR                (AC 3, 6)
                     payments/receipt.ts  fetch the receipt link in the page; PDF bytes as-is,
                                          otherwise the page saved as PDF                       (AC 4)
                     test/fakePortal      gateway pages (layout shuffled per visit), QR page, a test
                                          hook "the operator approved", payments list with dates and
                                          receipt links, receipt PDF
apps/desktop         payments.ts          Pay flow and its state; watches the window coming back from
                                          the gateway; I've paid / Show a new QR / Cancel; Check
                                          payments; saves receipt-<ID>.pdf into the linked folder (or
                                          the app's Receipts folder); opens a receipt       (AC 4-8)
                     electronPage         savePdf() via printToPDF (for an HTML receipt)
packages/ui          strip: payment states; Submitted rows: Pay (desktop); Submitted tab: Check
                     payments; Paid rows: Receipt / Get receipt / Save receipt as…; website: payment
                     details + "Open the receipt in the desktop app"
```

## Order of work (red → green → refactor)

1. Contracts; core rules (history parsing, paid record) test-first.
2. Backend route, sample client, shared contract suites.
3. Fake portal: payments list, receipt, gateway with shuffled layouts and a QR page.
4. Automation flows test-first against it (Chrome): history, pay to QR, missing step → manual, receipt,
   already paid never sent to the gateway.
5. Electron: savePdf; payments manager; Electron e2e extended with a payment.
6. Screens test-first.
7. Visual review in the app (trial backend + fake portal).
8. PR, CI green; merge → the app updates itself (0.1.N).
9. **With you**: on your Mac, the receipt link and the gateway steps are checked against the real portal
   while logged in (as for the hand-off), any difference fixed; then you pay one real application (₹500).

## Risks

- **The gateway's pages** were seen once (11 Dec) and change layout; found by text, with the "manual"
  fallback so a changed page never blocks paying.
- **The receipt link** hasn't been opened yet; it may be a PDF or a page. Both handled; confirmed in step 9.
- **Payment showing late** on the portal: "not yet" + Check again / Check payments.
