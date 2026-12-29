# Plan 0019: Link folder remembers where you were

Spec: `docs/specs/0019-link-folder-remembers.md` (approved 23 Dec 2026; merge waits for Ilyas). Tests first.

1. `apps/desktop/src/main/linkStart.ts`: `LinkStart(file)` with `remember(picked)` (saves the folder above) and
   `get()` (that folder, or the nearest above that exists). Tests: nothing saved, saved and read by a new
   instance, latest wins, missing folder, nothing exists, a save that fails doesn't stop linking.
2. `main/index.ts`: the Link folder window starts at the applicant's folder, else `get()`; `remember` after a pick.
3. `npm run check`, pull request, CI. **Merge waits for Ilyas**: it releases a new desktop version.
