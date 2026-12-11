# Plan 0001: Main dashboard

Implements [spec 0001](../specs/0001-dashboard.md). Status: **approved; built; revision 3 in progress**.

## Revision 3 changes (spec rev. 3)

| Layer | Change |
|---|---|
| core | Remove `seen.ts` and `needsAttention`; add `openingStage` (AC 2); `filterApplicants` ignores stage while searching (AC 3) |
| ui | Remove NeedsAttention and SeenStore; StageTabs: Needs fix first, no All; Dashboard opens on `openingStage` and re-applies it on batch change; "Searching all stages" note |

## Revision 2 changes (spec rev. 2)

Same packages and test-first order; the deltas:

| Layer | Change |
|---|---|
| contracts | Remove `approved` from `PIPELINE_STAGES` |
| core | Remove approve/unapprove and readyToPay (AC 3/7 old). Add `selection.ts` (selectable, select all shown, prune; AC 7) and `seen.ts` (newly needing fix; AC 3). Submitted → Pay. `countByStage` adds the All total. |
| api-client | Remove approve/unapprove; sample data has no approved applicants |
| ui | Replace PipelineRail with StageTabs (AC 10); remove ReadyToPay and the approve tick; NeedsAttention becomes collapsible with auto-expand (AC 14); SubmitBar + ConfirmSubmitDialog (AC 13); NamePair labels "Old name / New name"; Needs fix rows show their reason |


## Tooling

| Need | Choice | Why |
|---|---|---|
| Web app | Vite + React 19 + TypeScript | Fast dev server, static build deployable anywhere (Render static site) |
| Tests | Vitest + Testing Library + jsdom | Same config style across packages; Vite-native |
| Styling | Plain CSS with custom properties (design tokens), CSS modules per component | No framework lock-in; tokens shared by web and desktop |
| Font | Anek Latin (variable, self-hosted via `@fontsource-variable`) | Works offline in the desktop app; no Google Fonts request |

## New packages

The dashboard is used by both the website and the desktop app, so it can't live inside `apps/web`
(apps never import apps). Two packages are added; the dependency rules are extended accordingly.

| Package | Contains | May depend on |
|---|---|---|
| `packages/api-client` | `ApiClient` interface + HTTP implementation (later) + **mock implementation** with sample data | contracts |
| `packages/ui` | React components and design tokens shared by web and desktop | contracts, core, api-client |

`apps/web` and `apps/desktop` gain `ui` and `api-client`. The UI never detects its platform: the host
app passes `capabilities` (`{ desktop: boolean }`), so desktop-only actions are a prop, not a check.

## Where each piece lives

```
packages/contracts/src/features/gazette-name-change/
  applicant.ts        Stage, Source, NeedsFix, ApplicantSummary, Batch types
packages/core/src/features/gazette-name-change/dashboard/
  stages.ts           stage order, next action per stage, approve/unapprove transitions   (AC 6, 7)
  summary.ts          stage counts, needs-attention list, ready-to-pay total            (AC 1, 2, 3)
  filter.ts           search + stage/source/batch filters                               (AC 4, 5)
  batches.ts          batch naming by date                                              (AC 8)
  applicationId.ts    grouped display + normalised search                               (AC 9)
  *.test.ts           one test file per module, written first
packages/api-client/src/
  ApiClient.ts        interface: listApplicants, listBatches, approve, unapprove
  mock/               MockApiClient + sample data (every stage, every source, 2 batches, fix reasons)
packages/ui/src/
  tokens.css          colours, type scale, spacing from the spec
  features/gazette-name-change/dashboard/
    Dashboard.tsx         page composition; takes ApiClient + capabilities
    PipelineRail.tsx      six stages + Needs fix, click to filter                       (AC 10)
    NeedsAttention.tsx
    ReadyToPay.tsx        desktop: Pay all approved; website: explanation               (AC 11)
    ApplicantList.tsx     search, filters, name pair rows
    NamePair.tsx          the hitherto / hereafter signature element
    BatchSelector.tsx
    states/               Empty, Connecting, Unreachable                                (AC 12)
    *.test.tsx            component tests, written first
apps/web/
  index.html, src/main.tsx   mounts <Dashboard api={new MockApiClient()} capabilities={{desktop:false}} />
```

## Order of work (red → green → refactor at each step)

1. **Tooling**: Vitest in every package, root `npm test`; add `api-client` and `ui` packages; update
   `check-boundaries.mjs` and `docs/decoupling.md`; CI runs tests. *(No feature code.)*
2. **Contracts**: types only (no tests; the compiler checks them).
3. **Core logic, test-first**: AC 9 → 6/7 → 1/2/3 → 4/5 → 8. Each module: write failing tests, implement, refactor.
4. **Mock API client**: sample data covering every stage/source/fix reason; a test that the sample data
   exercises every stage and source (so the UI is always demoable).
5. **UI, test-first**: tokens → NamePair → PipelineRail (AC 10) → NeedsAttention → ReadyToPay (AC 11)
   → ApplicantList → BatchSelector → states (AC 12) → Dashboard composition.
6. **Web app shell**: Vite app mounting the dashboard with the mock client.
7. **Visual review**: run it, screenshot desktop and mobile widths, critique against the spec's visual
   direction and quality floor (focus, contrast, reduced motion), fix.
8. **PR**: all tests + boundary check + typecheck green in CI; screenshots in the PR description.

## Not in this plan

- Desktop (Electron) shell: it will mount the same `<Dashboard>` with `capabilities={{ desktop: true }}`
  in its own plan. Desktop-only UI (portal session strip, batch progress) is built here behind the
  capability flag and shown in tests, but only reachable from the desktop app later.
- Backend and the real HTTP client: own spec/plan. The mock is replaced without touching `packages/ui`.
- Actions behind the buttons (Generate form, Link folder, Pay…) are wired as callbacks; their real
  behaviour comes with their own specs.

## Risks

- **Paid list grows unbounded**: fine for v1 volumes; pagination/archiving goes in the backend spec.
- **Anek Latin availability on npm**: verified at step 1; fallback is self-hosting the font files.
