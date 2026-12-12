# Plan 0007: Desktop app updates itself

Implements [spec 0007](../specs/0007-app-updates.md). Status: **approved** (2026-12-12).

## Approach in one paragraph

Each release publishes, to the public repo `ilyas-kukshi/burhani-compugraphy-releases`, the installers
plus small update files with checksums. **Windows** uses `electron-updater` (the standard updater for
NSIS installers) reading that repo's latest release. **Mac** uses our own small updater: read
`latest-mac.json` from the latest release, download the zip for this processor, check its sha512,
unpack it with `ditto`, and on restart a tiny shell script (started detached as the app quits) waits for
the app to exit, swaps the new app in, removes the "from the internet" mark, and opens it; if anything
fails it puts the old app back. The Mac app is signed ad hoc (`identity: "-"`), which turns "damaged"
into the usual "Open Anyway" for the first install. The release job runs after the Mac and Windows jobs
pass, on every merge while the repository variable `AUTO_RELEASE` isn't `false`, and on "Run workflow"
always.

## New dependencies

| Package | Used by | Why |
|---|---|---|
| `electron-updater` | desktop (Windows only at run time) | The standard updater for NSIS installers: downloads, verifies, installs on restart. |

## Where each piece lives

```
packages/contracts/src/desktop/updates.ts
  UpdateState: idle | checking | downloading {version, percent} | ready {version} | latest | error {reason}
  (stays on the computer, like FolderView)

packages/core/src/desktop/updates.ts          (pure)                                  (AC 1, 3)
  compareVersions, newerVersion(manifest, current), parseMacManifest (strict),
  assetFor(manifest, arch), canRestartNow(runActive)

apps/desktop/src/main/updates/
  checksum.ts     sha512 of a file; refuse + delete on mismatch                           (AC 2)
  macUpdater.ts   check → download (net.fetch, follows the "latest" redirect) → verify →
                  unpack (ditto -x -k) → check the unpacked app's version → ready;
                  apply(): writes apply.sh, spawns it detached, quits                     (AC 4-6)
  apply.sh        wait for the app's process to exit; mv app → app.old; mv new → app;
                  xattr -dr com.apple.quarantine; open; on any failure mv app.old back and
                  open it; remove app.old; log to the updates folder
  winUpdater.ts   electron-updater: autoDownload, no auto install; restart = quitAndInstall    (AC 7)
  updates.ts      picks the platform's updater; checks on start and every 2 h; holds the
                  state; Restart waits while a submission runs (Submissions.current)      (AC 3)
  (bridge/preload/index: updates.state, onState, check, restart, version)

packages/ui
  app/UpdateNotice.tsx              "Update ready (0.1.42) · Restart to update" in the strip area;
                                    "Restarts after the submission finishes" while a run is active
  settings/SettingsPage.tsx         About this app: version, Check for updates, status, reasons
  (desktop only, through an `updates` adapter like `documents` and `portal`)

apps/desktop/electron-builder.yml
  mac: targets dmg + zip (zip feeds the updater), identity "-" (ad hoc)
  publish: github, owner ilyas-kukshi, repo burhani-compugraphy-releases (writes app-update.yml for
  Windows; nothing is published by electron-builder itself)

apps/desktop/scripts/
  set-version.mjs    0.1.<run number> into package.json before building
  mac-manifest.mjs   latest-mac.json: version, date, per-arch zip name, size, sha512
  updater-e2e.mjs    Mac CI: installs the built app in a temp folder as version N, serves a
                     local release N+1, runs the updater + apply.sh, checks the app is N+1 and
                     opens (--smoke-test); then the failure cases                         (AC 4-6)

.github/workflows/desktop.yml
  mac / windows jobs: set version, build (zip too), run updater-e2e on Mac, upload artifacts
  release job (needs mac + windows; on push to main when vars.AUTO_RELEASE != 'false', or
  workflow_dispatch): download artifacts, create release v0.1.<n> in the releases repo with
  RELEASES_TOKEN, upload dmgs, zips, latest-mac.json, exe, blockmap, latest.yml        (AC 8, 9)
```

## Order of work (red → green → refactor)

1. Contracts + core rules, test-first (AC 1, 3).
2. Checksum and Mac updater with a fake release server and a fake app folder (unit tests on Linux for
   everything but `ditto`/`xattr`/`open`, which run in the Mac CI test) (AC 2, 4-6).
3. `apply.sh` + `updater-e2e.mjs` on the Mac CI machine (AC 4-6).
4. Windows updater wiring; installer built with `latest.yml` (AC 7).
5. Screens: update notice, Settings → About this app (tests first).
6. Build config: ad-hoc signing, zip target, version script, manifest script.
7. **Releases repo** (I create it, public, empty) and **RELEASES_TOKEN** (you add it; steps below).
8. Release job; first release from this branch's merge (AC 8, 9: checked by pushing a change, then
   with `AUTO_RELEASE=false` and Run workflow).
9. README: first install from the releases page; how to switch to release mode.
10. **PR** together with PR #6 (merged first), CI green.
11. **Hands-on (with you)**: install the first self-updating version on Mac (expect Open Anyway, not
    damaged) and Windows; I merge a tiny change; Check for updates → Update ready → Restart → new
    version (AC 10). Then the dummy submission from PR #6.

## The token (step 7, for you; I'll repeat these when we get there)

GitHub → Settings → Developer settings → Fine-grained tokens → Generate: repository access "Only select
repositories" → `burhani-compugraphy-releases`; permission Contents: Read and write; expiry 1 year. Then
the code repo → Settings → Secrets and variables → Actions → New secret `RELEASES_TOKEN`.

## Risks

- **Mac without signing**: the swap relies on the app being in a folder you can write to (Applications
  normally is for an admin user). If not, Settings says so and nothing changes.
- **Keychain prompt** after updates (spec): Always Allow once per update, or sign in again.
- **Ad-hoc signing** removing "damaged" is expected from how macOS treats signed-but-unknown apps; if your
  Mac still says damaged on the first install, the Terminal command from before is the fallback, once.
- **Every merge ships** during the proof of concept: a merge that passes CI but misbehaves reaches both
  computers at their next restart. Release mode (later) avoids that.
- **Public releases**: the app's code (not data, not secrets) can be read by anyone who downloads it.
