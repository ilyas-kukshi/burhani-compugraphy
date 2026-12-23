# Plan 0018: Generated form: bigger name boxes, bigger text

Spec: `docs/specs/0018-form-layout.md` (approved 23 Dec 2026). Tests first at each step.

## 1. Text positions and sizes (core `form/fields.ts`, `form/layout.ts`)
- Tests: names centred both ways in the taller boxes, up to 14 pt; reason 10 pt; new name 12 pt; address up
  to 12 pt on lines 14 pt apart; long values still fit or give the same errors.
- Build: new slot geometry; `align: "center"` for name boxes.

## 2. Redrawn name table (core `form/redraw.ts`, new; called by `form/render.ts`)
- Cover the name rows and the blocks above and below, copy the blocks from the template page at their new
  height, move the two labels, draw the table lines, all following the scan's slight turn.
- Tests: one page, same size, the template file is untouched.
- Visual check: render normal and long examples to PNG and look for joins, cut text and overlaps.

## 3. Signature check (core `signatures/`, `scripts/build-template-reference.mjs`, desktop `signatures.ts`)
- Build a second reference from a blank form in the new layout, with the two moved boxes 8.5 pt lower.
- Check against both and keep the better match.
- Tests with synthetic forms in both layouts, including that an unsigned form of either layout is never
  reported as signed.

## 4. Docs, check, ship
- `docs/specs` status, spec 0002 note, `npm run check`, a printed sample for Ilyas.
- Branch `form-layout-0018`, pull request. Merge only when Ilyas says "merge" (it releases a desktop version).
- After the release: update `claude/current-status.md` and `claude/project-context.md`.
