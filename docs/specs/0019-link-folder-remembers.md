# Spec 0019: Link folder remembers where you were

Status: **approved** (2026-12-23)
Workflow: spec → plan → build (tests first)
Changes: spec 0004 (where the folder window opens). Desktop app only; nothing changes on screen.

## What changes

For an applicant with no folder yet, **Link folder** opens at the folder that held the last one linked: after
linking `D:\scanner\applicant`, the next window opens at `D:\scanner`, also after restarting the app.

- Each pick updates it. Cancelling doesn't.
- An applicant who already has a folder still opens at their own folder.
- If the remembered folder is gone (renamed, drive unplugged), the window opens at the nearest folder above that
  exists. If there is none, the system decides.
- Remembered on each computer separately. Until something is linked after the update, the system decides.

## Acceptance

1. Link `…/scanner/applicant`; another applicant's window opens at `…/scanner`.
2. The same after restarting the app.
3. Cancel a window: the remembered folder stays.
4. Delete `…/scanner`: the window opens at the folder above it.
