# Plan 0028: Payment summary recognised without the price

1. Tests: `summary.test.ts` (any fee, another ID, another page); the fake portal charges ₹700 and can show another
   application's ID; the screens' messages without an amount.
2. Build: one `showsSummary` in `summary.ts`, used by `submit.ts` and `payments/pay.ts`; messages in `ui`.
3. `docs/portals/gazette-name-change.md`: the new fee and rules.
4. `npm run check`, the desktop end-to-end test, pull request, merge (pre-approved).
