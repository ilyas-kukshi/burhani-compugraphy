# Spec 0007: Desktop app updates itself

Status: **draft** (2026-12-12)
Workflow: spec → plan → build (tests first)
Depends on: spec 0004 (desktop app, installers built by the desktop workflow).
(Spec 0006 stays payment and receipts.)

## Purpose

Today every merge means downloading and installing the app again on each computer. After this spec,
the installed app finds a new version by itself, downloads it in the background, and switches to it on
the next restart. You install by hand once more (the first version that can update itself), then never
again.

## Decided (12 Dec 2026)

- **Mac: the app updates itself without an Apple Developer account.** Apple's own update mechanism only
  works for apps signed with a paid Apple account, so the app does it itself: it downloads the new
  version, checks it, and swaps itself in when it restarts.
- **Where updates come from: a separate public GitHub repository** holding only the installers and
  update files (`burhani-compugraphy-releases`). The code repo stays private. The installers contain no
  data or secrets; nothing works without signing in.
- **When an update goes out: every merge to main for now (proof of concept).** Later (v1), only when you
  say a version is ready. Both are built now; switching is one setting, no code change.

## What the operator sees

- **Nothing, most of the time.** The app checks when it opens and every 2 hours, and downloads a new
  version in the background.
- When one is ready, the strip at the top shows **"Update ready (version 0.1.42) · Restart to update"**.
  - **Restart to update** closes the app, puts the new version in place and opens it again (a few seconds).
  - Not restarting is fine: the update is put in place the next time the app is closed and opened.
  - **Never during a submission**: while a batch is running, Restart to update waits ("Restarts after the
    submission finishes"), and closing the app mid-batch doesn't apply it either; the batch's Continue
    offer (spec 0005) still works after the update.
- **Settings → About this app** shows the version and "Check for updates" (with "You have the latest
  version" / "Downloading 0.1.42…" / "Update ready").
- If an update can't be downloaded or put in place, the app keeps working on its current version and
  Settings says why ("Couldn't update: no internet" / "Couldn't replace the app in Applications: move it
  to Applications first"). It tries again at the next check. It never leaves a broken app behind.

### Mac specifics (no Apple account)

- The app must be in **Applications** (or another folder you can write to) to replace itself. Opened
  straight from the downloaded disk image, it can't; Settings says so.
- After the first update, macOS may ask once to let the app use its saved sign-in ("Burhani Compugraphy
  wants to use your confidential information…"): choose **Always Allow**. If that's declined, the app
  just asks you to sign in again. (This is the price of not signing with an Apple account.)
- The "Open Anyway" step is only for the first install by hand; updates the app puts in place itself
  open without it.

### Windows

Uses the standard Windows updater for apps like this one: downloads in the background, installs on
restart. The "Windows protected your PC" warning is only for the first install by hand.

## Versions and releases

- Every release gets a new version number: `0.1.<build number>` (for example `0.1.42`), shown in the app.
- A release is: the Mac apps (Apple Silicon and Intel), the Windows installer, and the small files the
  apps read to learn about the newest version, each with a checksum. The app refuses a download whose
  checksum doesn't match.
- **Proof-of-concept mode (now):** every merge to main that passes all checks (including the Mac and
  Windows app tests) is published as a release.
- **Release mode (later, v1):** merges don't publish. You run "Release" (GitHub → Actions → desktop →
  Run workflow, or ask me) when a version is ready. One switch in the repository's settings
  (`AUTO_RELEASE`) chooses the mode.
- Installers for a first install are downloaded from the releases page of the public repo (a stable link
  for the latest version), not from Actions artifacts any more.

## What I need from you (once, during the build)

1. **Create the public repo** `burhani-compugraphy-releases` on GitHub (empty), or let me create it.
2. **A token for publishing**: a fine-grained GitHub token that can only write to that one repo, added as
   a secret named `RELEASES_TOKEN` in the code repo's settings. You paste it into GitHub yourself; it never
   goes through chat. I'll give click-by-click steps.

## Acceptance criteria (each becomes a test first)

Rules (pure code):
1. Version comparison and "is there something newer" from the update file; a newer version is offered,
   the same or older is not; a malformed file is ignored.
2. A downloaded file whose checksum doesn't match is refused and deleted.
3. Restart to update waits while a submission is running, and applies after it finishes.

Mac self-updater (tested on the Mac CI machine against a local copy of a release):
4. Finds the newer version, downloads the right one for the processor, checks it, and on restart the app
   in place is the new version and opens.
5. If the app's folder isn't writable, nothing is replaced and the reason is shown.
6. If anything fails half way, the old app is still there and opens.

Windows (CI): 7. the installer is built with the update files and a release is published with them.

Releases (CI):
8. Proof-of-concept mode: a merge to main publishes a release with a new version; a failed check
   publishes nothing.
9. Release mode: merges don't publish; running "Release" does.

With you:
10. Install the first self-updating version by hand on your Mac and on Windows; merge any small change;
    within 2 hours (or Settings → Check for updates) both show "Update ready", restart, and show the new
    version.

## Out of scope

- Signing with an Apple Developer account or a Windows certificate (can be added later; the Mac updater
  would then switch to Apple's own mechanism).
- Forcing an update, or blocking old versions from talking to the server.
- Rolling back to an older version from inside the app (install an older one by hand from the releases page).

## Questions

1. Create the public repo yourself, or should I (I'd need your go-ahead to create it)?
2. "Restart to update" only (you choose when), as above: OK? Or should the app also restart by itself
   when it's idle, e.g. overnight?
