# Packaging راوی as a DeepSeek Harness plugin

Status: **researched, not yet implemented.** This file records what the dsh
extension surface actually is (verified against the published packages and the
upstream docs in `docs/dsh-prompts/`), and the concrete plan so the next step is
mechanical rather than exploratory.

## What dsh is

`deepseek-ai/deepseek-harness` is an agent harness built on Cordis with an
"everything is a plugin" architecture: models, tools, sessions, the loop and the
**web UI itself** are plugins. It ships as individual npm packages
(`@deepseek-ai/dsh`, `dsh-session`, `dsh-tools`, `dsh-client-*`, …), so a plugin
can be built against the published packages without cloning the monorepo (30k
files).

A bundle package declares:

```json
{
  "dsh": { "bundle": { "patch": "./cordis.patch.yml" } }
}
```

and `cordis.patch.yml` inserts host plugins and client plugins by name:

```yaml
- insert:
    - id: ravi-host
      name: '@ravi/dsh-ravi-host'
    - id: ravi-ui
      name: '@ravi/dsh-client-ui-ravi'
```

Browser entries are built artifacts in `lib/client.js`, shaped as:

```js
window.__ModuleLoader__.load({ id: '<package>', factory: (require) => { … } })
```

where `require` resolves the platform module table (React, `dsh-client-*`, …) —
no bundler globals, no import map.

## The three slots راوی needs

Verified in the installed packages' `SlotMap` declarations:

| Ravi surface | Slot | Kind / scope |
|---|---|---|
| The whole game view (thread + rail + composer) | `conversation.session` | `single`, `session`; owner receives `{ view?: string }`, so registering a View named `ravi` lets our screen replace the chat body for that tab |
| The View tab in the header | `conversation.view` | `list`, `session` |
| Action cards above the input | `conversation.input.dock` | `list` |
| Mission rail | a `sidebar.right.pane.tab` registration, or the right column inside our own view | — |

Because a View can own the full body, v0.1 of the plugin will render the *entire*
three-column game inside `conversation.session` when `view === 'ravi'`. That keeps
the layout exactly as designed and avoids fighting the host's own sidebar.

## Host side

The narrator call belongs on the host, not in the browser:

- a Cordis plugin (`inject: ['tools' | 'settings']` as needed) exposing a
  `ctx.ravi` service with one operation: `narrate(turnRequest) → NarratorReply`;
- prompt assembly, delta coercion and the reducer are reused verbatim from
  `src/core` — they are pure TypeScript with no DOM or fetch dependency;
- the provider config (Kilo Gateway / DeepSeek / custom) is read from plugin
  config and `ctx.settings`, never from the browser;
- transport: plain `fetch` to the OpenAI-compatible endpoint, identical to
  `server/raviApi.ts`.

## Packaging steps

1. `packages/ravi-core/` — `src/core` as published, dependency-free ESM + types.
2. `packages/ravi-dsh-host/` — Cordis plugin; `apply(ctx)` registers `ctx.ravi`.
3. `packages/ravi-dsh-client/` — the React tree in `src/ui`, with `useGame`
   swapped for a `ctx.ravi`-backed adapter; built to `lib/client.js` in the
   factory format above (esbuild wrapper, externals resolved via `require`).
4. `packages/ravi-bundle/` — the `dsh.bundle.patch` package that inserts both,
   plus `icon.svg`, `locale/{fa,en}.json` and `docs/DETAIL.md`.
5. Verify inside the sandbox:

   ```bash
   npm i @deepseek-ai/dsh
   npx dsh web --no-open          # publishes the Web UI on 127.0.0.1:3080
   # load our overlay:
   npx dsh web --patch ./packages/ravi-bundle/cordis.patch.yml
   ```

   Acceptance: the app boots, `window.__DSH_BOOT__.entries` lists our client
   package, the `راوی` view appears in the session header, three turns resolve,
   and the panels update from the same reply.

## Known unknowns (to resolve while implementing)

- **Remote methods.** dsh generates typed Remote descriptors (Typert) for
  host↔client calls. If hand-written descriptors are not accepted, fall back to a
  plugin-owned exact Fetch route under `/api/ravi/*` — the docs explicitly allow
  feature-owned routes.
- **Build of `lib/client.js`.** The upstream build helper (`clientBundle` with
  rolldown + lightningcss) lives inside the monorepo. Our wrapper must reproduce:
  the `__ModuleLoader__.load` factory shape, `require`-based externals, and the
  deferred stylesheet metadata. Start without CSS modules (one plain stylesheet
  injected by the factory) and add the metadata form if the loader rejects it.
- **Version pinning.** dsh is a developer preview with breaking changes; pin the
  `@deepseek-ai/*` versions the plugin is built against in `peerDependencies`.

## MCP: what was vendored, and what we took

`docs/dsh-prompts/` now carries the MCP layer alongside the system-prompt
material — see `MANIFEST.json` for sources and checksums:

- `mcp-subsystem.md` — how dsh models servers, tools, resources and server-level
  *instructions*.
- `mcp-memory-guide.md`, `mcp-computer-use-guide.md` — two shipped servers used
  end to end, including config shape.
- `mcp-rendered-system-prompt.md` — a real assembled prompt in which MCP tools
  are live, plus `mcp-tool-schemas.json` for the exact schema shape.
- `mcp-cordis-config.yml` — the config that wires a server into a session.

Three things we took, and one we did not:

1. **Server instructions are prompt material.** dsh injects them as their own
   section, not as tool descriptions. Ravi's analogy is the `CHANNEL`/`RHYTHM`
   sections: instructions that frame the turn, separate from the state.
2. **Tool schemas are a contract, not documentation.** Names, `description` and
   parameter docs are what the model actually reads — the same discipline as
   `prompts/narrator.contract.md`.
3. **On-demand loading.** dsh ships MCP resources without loading every tool into
   the prompt (`2026-10-08-mcp-on-demand-tool-loading`). Ravi does the equivalent
   with the ledger: 14 ranked facts and an adjacency list, never the whole history.
4. **We did not adopt MCP itself** for the MVP. There is no server to talk to; the
   transport layer (`src/core/transport.ts`) is deliberately one interface, so an
   MCP-backed narrator or tool server can be added behind it later without
   touching the reducer, the director or the UI.
