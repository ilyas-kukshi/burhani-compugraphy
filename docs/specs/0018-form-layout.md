# Spec 0018: Generated form: bigger name boxes, bigger text

Status: **approved** (2026-12-23)
Workflow: spec → plan → build (tests first)
Changes: spec 0002 (the generated form), spec 0004 (signature check).

## Purpose
Names, reason and address on the generated form are too small to read comfortably. Ilyas approved the look
from printed-layout samples on 23 Dec 2026.

Applies to the form the app generates. The official blank template file is not changed.

## Name table
- Both name rows are about 20 pt tall (printed: about 12 pt). Column widths don't change.
- The app covers the printed rows and draws the taller ones.
- "Old Name" and "New Name" sit in the middle of their taller cells.
- The heading and instructions above move up 8.5 pt. The note and the guardian and old-name signature block
  below move down 8.5 pt. From "To, The Director" downwards nothing moves.
- Names are bold, up to 14 pt (was 9), centred both ways. Long names narrow, then shrink, to 6.5 pt at
  the smallest, as now.

## Reason
- Starts at 10 pt (was 8.5), shrinks to 6.5 pt as now.

## New name and address (bottom)
- Printed labels stay exactly where they are.
- New name: bold, up to 12 pt (was 9), 7 pt at the smallest.
- Address, pincode and mobile: up to 12 pt (was 9), 7 pt at the smallest, up to 4 lines, 14 pt apart.
- The typed lines therefore don't line up one-to-one with the printed labels.

## Signature check
- Handwritten and agent forms, and generated forms printed earlier, still use the official layout.
- So the check knows both layouts and, for each scan, uses the one that matches it better.
- It stays optional.

## Not in this spec
- Forms already saved in folders don't change; generate again to get the new layout.
- The web and desktop screens don't change.

## Risk
The generated form is no longer an exact copy of the official one. It isn't known whether DGPS accepts it.
