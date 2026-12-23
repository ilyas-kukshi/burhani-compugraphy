# Spec 0020: Large PDFs are shrunk automatically

Status: **approved** (2026-12-23)
Workflow: spec → plan → build (tests first)
Changes: spec 0004 (preparing the files). Desktop app only; no new screens or buttons.

## Why

The app already shrinks JPGs over the portal's 1 MB, but refuses a PDF over 1 MB and asks for a new scan.

## What changes

A PDF over 1 MB is shrunk to fit, by saving the scanned pictures inside it again. The original in the folder is
never changed.

- **As sharp as fits.** The app tries the best quality first and stops at the first that fits in 1 MB.
- **Never below 120 dots per inch**, so the document stays readable (DGPS has rejected an unreadable one).
  Counted on an A4 page, or the real page if it's larger (up to A3). If it
  still doesn't fit: "affidavit.pdf is 14.2 MB and can't be brought under 1 MB without becoming unreadable. Scan it
  again at a lower quality."
- **The documents page says so**, as it does for JPGs: "AP-ADHR.pdf → 820 KB (was 2.4 MB)", with View to look at it.
- **Numbered pages** (`aff-1.pdf`, `aff-2.jpg`): the PDFs among them are shrunk too, so the set fits in 1 MB.
- Everything else on a page (typed text, page order, page size, rotation) stays as it was.
- PDFs of 1 MB or less are uploaded untouched, as now.
- The signature check keeps reading the original scan.

## Not included

- PDFs whose size isn't from ordinary scanned pictures (JPEG or plain 8-bit colour or grey). Those keep today's
  message.
- JPGs and photos: no change.
- Updating on the portal still takes only JPG (spec 0010).

## Acceptance

1. A 2.4 MB one-page scanned PDF is prepared at 1 MB or less, still one page of the same size, with the note.
2. A four-page scan over 1 MB fits, pages in order, no picture under 120 dots per inch.
3. A PDF that can't fit at 120 dots per inch is flagged with the message above.
4. Numbered pages with a large PDF among them become one PDF of 1 MB or less, in order.
5. A PDF of 1 MB or less comes out byte for byte the same.
6. The original's bytes never change.
7. A large PDF with no picture the app can shrink keeps today's message.
