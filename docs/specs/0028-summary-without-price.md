# Spec 0028: Payment summary recognised without the price

Status: **approved** (2027-01-02, by Ilyas)
Changes: specs 0005, 0006, 0010, 0016 and 0025, wherever they check or show ₹500.

## Why
The fee went from ₹500 to ₹700 on 1 Jan 2027. Submit and Pay looked for "500" on the payment summary, so
applications that were created correctly went to Needs fix: "the payment summary didn't show it".

## What changes
- Submit, Retry, Update on portal and Pay accept the payment summary when it's that page and it shows this
  application's ID. The fee isn't checked.
- The app's messages no longer name an amount. The operator sees it on the payment page before paying.
- Applications already in Needs fix for this continue with Retry, on the same ID.

## Acceptance
1. A summary with any fee is accepted when the ID is right.
2. A summary with another application's ID is refused.
3. Another page is refused, even if it shows the ID.

## Not in this spec
The new document rules in the same Government Resolution (self-declaration in place of the affidavit).
