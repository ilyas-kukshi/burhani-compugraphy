# Plan 0020: Large PDFs are shrunk automatically

Spec: `docs/specs/0020-shrink-large-pdfs.md` (approved 23 Dec 2026, merge pre-approved). Tests first.

1. `apps/desktop/src/main/shrinkPdf.ts`: `shrinkPdf(bytes, budget)` returns the smaller PDF, or why not (no picture
   it can shrink, or doesn't fit). With pdf-lib and sharp, both already used:
   - find the JPEG and plain 8-bit pictures; dots per inch are counted along the long side of an A4 page, or of the
     largest page if that's longer (a page over A3 size is a phone app's made-up size and counts as A4);
   - try 300/80, 300/65, 200/80, 200/65, 150/75, 150/60, 150/50, 120/50 (dots per inch / JPEG quality), always from
     the original picture; keep a picture as it is when the new one isn't smaller; stop at the first that fits;
   - leave masks, CMYK, indexed and fax-style pictures alone.
   Tests: acceptance 1, 2, 3, 6, 7, plus rotated pages, grey pictures and one picture used on two pages.
2. `prepare.ts`: a single PDF over 1 MB goes through `shrinkPdf`; numbered sets with PDFs are put together and, if
   over 1 MB, shrunk the same way. Tests: acceptance 4, 5; the old "flags one over 1 MB" test changes to match.
3. Spec 0004's "Preparing the files" points to this spec.
4. `npm run check`, look at the results by eye, pull request, CI. Merge (pre-approved): it releases a new
   desktop version. Then `claude/current-status.md` and `claude/project-context.md`.
