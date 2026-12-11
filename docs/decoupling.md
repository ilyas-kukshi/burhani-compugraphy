# Decoupling rules

This is one repo, but it's built so any part can be moved into its own repo later
without rewriting it. These rules are enforced by `npm run check:boundaries`
(`scripts/check-boundaries.mjs`) and by TypeScript project references.

## Dependency graph

```
                 @bc/contracts            (API types; depends on nothing)
                 ▲     ▲      ▲
          @bc/core ◄─ @bc/api-client      (domain logic | how clients call the backend)
           ▲  ▲  ▲        ▲
           │  │  │     @bc/ui             (React components + tokens; uses core + api-client)
           │  │  │        ▲
           │  │  └── @bc/automation       (Playwright; Node only)
           │  │           ▲
   @bc/backend  @bc/web   @bc/desktop
```

| Workspace | May depend on |
|---|---|
| `packages/contracts` | nothing |
| `packages/core` | contracts |
| `packages/api-client` | contracts, core (its mock applies the same rules the backend will) |
| `packages/automation` | contracts, core |
| `packages/ui` | contracts, core, api-client |
| `apps/backend` | contracts, core |
| `apps/web` | contracts, core, api-client, ui |
| `apps/desktop` | contracts, core, api-client, ui, automation |

## Rules

1. **Apps never import other apps.** If two apps need the same code, it moves to a package
   (shared React components live in `packages/ui`, used by both web and desktop).
2. **Backend and clients share only `@bc/contracts`.** Clients talk to the backend over HTTP,
   using request/response types from contracts. Nothing else about the backend is visible to them.
3. **Import packages by name only.** `import { x } from "@bc/core"`, never `@bc/core/src/...`.
   Each package exposes a deliberate public API from its `index.ts`.
4. **No relative imports across workspaces.** `../../packages/core/...` is not allowed.
5. **`@bc/core` and `@bc/contracts` are platform-neutral.** No `fs`, no DOM. Anything
   platform-specific (reading a file, rendering a preview) is passed in by the caller.
6. **`@bc/ui` never detects its platform.** The host app passes `capabilities` (e.g. `{ desktop: true }`),
   and desktop-only actions depend on that prop, not on checks for Electron or `window`.
7. **`@bc/automation` knows nothing about its host.** No Electron, no HTTP, no UI. It takes plain
   inputs (data + file paths) and reports progress/results through callbacks, so it can run
   from the desktop app today and from a CLI or worker later.
8. **Features are isolated.** Each layer keeps feature code in `src/features/<feature-id>/`
   (first: `gazette-name-change`). A feature never imports another feature. Code that two
   features need moves up into that layer's shared code.
9. **Config comes from the environment.** No hard-coded URLs, secrets or account details.

## Splitting later

| To split out | What moves with it |
|---|---|
| Backend into its own repo | `apps/backend` + `packages/contracts` (published as a private package) + whatever it uses from `packages/core` |
| Desktop into its own repo | `apps/desktop` + `packages/automation`; consume contracts/core as published packages |
| One feature into its own app | its `features/<feature-id>/` folders from each layer |
