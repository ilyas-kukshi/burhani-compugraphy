# Plan 0026: Several photo and address proofs

1. Tests first: `documents/slots.test.ts` (Aadhaar in both, overlaps, message names the document),
   `documents/checks.test.ts` (several proofs pass, none is a problem, one photo and form),
   `DocumentsPage.test.tsx` (sections, "also in", problems in their section, the count), and the fake-portal submit and
   update tests with several proofs.
2. Core: `slots.ts` (placing Aadhaar; message), `checks.ts` (at least one proof).
3. UI: `DocumentsPage.tsx` and its CSS, grouped by section. No change to the server's data: it still gets slot ids only.
4. Docs: `docs/features/gazette-name-change.md`; notes in specs 0004 and 0008.
5. `npm run check`, look at the page, pull request, merge (pre-approved).
