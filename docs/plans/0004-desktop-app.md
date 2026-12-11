# Plan 0004: Desktop app, document folders and checks

Implements [spec 0004](../specs/0004-desktop-app.md). Status: **draft, awaiting approval**.

## New dependencies

| Package | Used by | Why |
|---|---|---|
| `electron` | desktop | The app shell (Windows and Mac). |
| `electron-builder` (dev) | desktop | Builds the `.dmg` and `.exe` installers. |
| `sharp` | desktop (main process) | Fast image decoding, cropping, resizing and JPEG compression; prebuilt for Electron on Mac and Windows. |
| `pdf-lib` | already in core | Combining pages into one PDF; pulling the scanned image out of a PDF page. |

No OCR or AI libraries in this spec. Folder watching uses Node's built-in `fs.watch`.

## Where each piece lives

```
packages/contracts/src/features/gazette-name-change/documents.ts
    Slot ids; DocumentReport {linked, total, checked, blocking, warnings: [{rule, fingerprint}],
    signatures}; WarningConfirmation {rule, fingerprint, by, at}; SignatureMark; folder-missing flag.
packages/contracts/src/access.ts
    DesktopCodeRequest {challenge}, DesktopTokenRequest {code, verifier}

packages/core/src/features/gazette-name-change/documents/          (pure, browser + Node)
  slots.ts       file name → slot; pages grouped; unknown, hidden, duplicate, gaps      (AC 1)
  checks.ts      blocking checks 1–4 and warning rules 5–7, each a small function       (AC 2)
  fingerprints.ts  what a confirmation was about (slot contents + the details it reads) (AC 3)
  readiness.ts   Preparing ⇄ Ready to submit, Needs fix for a missing folder            (AC 4)
packages/core/src/features/gazette-name-change/signatures/          (pure image maths on greyscale arrays)
  frame.ts       find the form's printed frame on a scan; angle, scale, offset
  boxes.ts       signature boxes on the official form (measured from the template)
  ink.ts         ink in each box beyond what the blank form has there → signed/empty/unclear (AC 8)
packages/core/assets/forms/gazette-name-change/template-reference.json
    the blank form's frame and per-box ink, generated once by a script from the template

apps/backend   POST /applicants/:id/documents (report), /confirmations, /signatures;
               POST /api/auth/desktop-code (signed-in website) and /api/auth/desktop-token
               (one-time code + PKCE verifier → 30-day token); codes kept 2 minutes   (AC 9, 14)
packages/api-client   the same on HttpApiClient and MockApiClient; shared suites extended (AC 15)

apps/web       #/desktop-sign-in?port=…&state=…&challenge=…: signs in if needed, gets a one-time
               code, sends the browser to http://127.0.0.1:<port>/callback, says "You're signed
               in. You can close this tab."

packages/ui/src/features/gazette-name-change/documents/
  DocumentsPage.tsx      "See what's missing": slots, prepared sizes, problems, Confirm anyway,
                         Open folder, View                                            (AC 13)
  SignaturesDialog.tsx   cropped boxes, Signed / Not signed
  checklist: "Linked on another computer" + Link here
  (all through a `documents` adapter the host passes in; ui still never detects its platform)

apps/desktop/
  src/main/
    index.ts        window, menus, single instance, --smoke-test (open, load, exit 0)
    auth.ts         loopback sign-in (random port, state, PKCE), token in safeStorage   (AC 9)
    links.ts        applicant → folder, in the app's data folder on this computer      (AC 10)
    watch.ts        fs.watch with a short settle delay; re-read on open                 (AC 11)
    readFolder.ts   list files → core slots → prepare → checks → report to the server  (AC 10–12)
    prepare.ts      photo 160×210 5–20 KB; JPG ≤ 1 MB; pages → one PDF ≤ 1 MB; prepared
                    copies in the app's data folder, keyed by the original's size and time (AC 5–7)
    signatures.ts   PDF/JPG → greyscale with sharp → core signature check               (AC 8)
    ipc.ts          the small typed set of calls the screens may make
  src/preload.ts    exposes only that set (contextIsolation on, no Node in the renderer)
  src/renderer/     the website's screens with HttpApiClient (token mode, backend address) and
                    the desktop `documents` adapter; capabilities { desktop: true }
  electron-builder.yml   dmg (arm64 + x64), nsis (x64); unsigned; sharp unpacked from the archive
  test/fixtures/    sample photos, documents and synthetic signed/blank/turned/faint form scans

.github/workflows/desktop.yml   on main and on PRs touching desktop: build on macos-latest and
                    windows-latest, run --smoke-test, upload the installers as run artifacts (AC 16)
```

## Order of work (red → green → refactor)

1. **Contracts** for document reports, confirmations, signature marks, desktop sign-in.
2. **Slots from file names**, test-first (AC 1).
3. **Checks, rules, fingerprints and readiness**, test-first (AC 2–4).
4. **Signature check in core**, test-first (AC 8): measure the boxes and frame on the template (script
   → `template-reference.json`); frame finding with angle; ink per box; synthetic scans generated in
   the tests (blank, signed, guardian, turned 2°, scaled, faint, wrong page).
5. **Backend, sample client and shared suites**, test-first (AC 14, 15): document report, confirmations,
   signature marks, stage changes; desktop sign-in codes with PKCE.
6. **File preparation**, test-first (AC 5–7) with fixtures.
7. **Folder links, watching and reading** (AC 10–12), tested on temporary folders.
8. **Desktop sign-in** (AC 9): loopback server, website page, token storage.
9. **Documents screens in ui**, test-first: See what's missing, Check signatures, Confirm anyway,
   Linked on another computer (AC 13).
10. **Electron app**: main, preload, renderer wiring; runs against the live backend.
11. **Installers and CI**: electron-builder, the desktop workflow, smoke test (AC 16).
12. **Visual review**: the new screens in a browser with a fake desktop adapter, desktop and narrow.
13. **PR**, CI green on both operating systems.
14. **Hands-on on your Mac** *(with you)*: install, get past the unsigned-app warning, sign in, link a
    folder, watch the checklist, reach Ready to submit.

## Risks

- **No Electron window here**: this workspace can't show a desktop window. Everything except the window
  itself is tested here (core, backend, file preparation, folders, sign-in exchange, screens); the
  packaged app is opened by the smoke test on GitHub's Mac and Windows machines, and by you.
- **Unsigned on Mac**: macOS will refuse the first open ("can't be checked for malicious software").
  The README will show the one-time fix: System Settings → Privacy & Security → **Open Anyway**.
- **Signature check without real scans**: built on synthetic scans; anything it isn't sure of comes back
  "unclear" for you to decide, so a wrong "signed" is avoided at the cost of more questions until it's
  tuned on real scans.
- **PDF scans that aren't a single image per page** (e.g. "print to PDF" of a photo): the signature check
  can't read them and says "unclear"; documents still upload if they're within 1 MB.
- **sharp inside Electron** needs its native files kept outside the app archive; covered by the builder
  config and the smoke test on both systems.
