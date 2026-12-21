# Plan 0016: Pay several applications, one tab each

Spec: `docs/specs/0016-pay-several.md` (approved 21 Dec 2026; plan, build and merge approved). Tests first.
Both print buttons are kept (Print the page, Print receipt) until Ilyas says which he uses.

## 1. Selecting Submitted rows (core `dashboard/selection.ts`)

- `isSelectable`: Submitted too (not while a change is waiting). Kinds: ready_to_submit, submitted, published.
- Select all: the first kind shown, in that order.

## 2. Getting to the QR in two parts (automation `payments/pay.ts`)

- `summaryToQr(page)`: from the open payment summary, Proceed To Payment and the gateway steps to the QR.
- `goToQr` = `openPaymentSummary` + `summaryToQr` (unchanged behaviour). Fake-portal test for both parts.

## 3. Contracts and the screens' adapter

- `PayView.step` gains `ready` (summary open and checked, waiting for the tab to be chosen); `serial`.
- `PayWindowView { tabs: PayView[]; active?: string }`: the payment window, tabs in Sr. No. order.
- `DesktopPortal`: `pay(ids)` → `{ opened, alreadyPaid }`; `payment()`/`onPayment()` give the window;
  per tab: `selectPayTab`, `paidCheck`, `newQr`, `printPayTab`, `printPayReceipt`, `closePayTab`;
  `showPayments`, `cancelPayment` (closes the window).

## 4. Screens (ui)

- Applicant list: Submitted rows tickable for those who may pay (desktop); bar **Pay (N)**.
- `PayTabs`: the payment window's strip: one tab per applicant (Sr. No., name, status), the chosen tab's
  message, QR expiry and buttons (I've paid / Check again, Show a new QR, Print, Print receipt, Close tab).
  Closing a tab with a QR showing asks first.
- Portal strip on the dashboard: "Paying N: X paid" with **Show payment window**.
- Pay on a row = Pay for one.

## 5. Desktop

- `PaymentWindow`: a window with the strip (a second Vite page, `pay.html`, same preload) and one browser
  view per tab on the portal login; only the chosen view shows; links the portal opens stay in their tab.
- `Payments` keeps a session per tab: opens summaries one after another (Ready), goes to the QR when a tab
  is chosen, watches each tab (back on the portal, I've paid, every 20 s), and on Paid records it, saves the
  receipt and leaves the tab open. Pay-slip reads take turns on the one hidden reader page.
- Print: the tab's page with the print dialog. Print receipt: the pay slip loaded in a hidden view and printed.
- Closing the window: unpaid tabs stay Submitted; the background check continues. Submitting waits while
  unpaid tabs are open.

## 6. Check, merge, release

`npm run check`, PR, CI, merge; desktop release from main. First real run with Ilyas on two or three applications.
