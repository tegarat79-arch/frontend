# Prompts

## Why the prompt is a file, not a string

`prompts/narrator.rules.md` and `prompts/narrator.contract.md` are imported with
Vite's `?raw`, so they ship in the bundle unchanged but are edited, reviewed and
diffed like prose. `src/core/prompt.ts` only *assembles*:

```
rules.md
  ────────────  separator
STATE block        (generated from GameState: scene, vitals, conditions,
                    inventory, relations, open threads, turn)
  ────────────  separator
contract.md        (with {{LANG}} substituted)
```

That is the same shape DeepSeek Harness uses for its own system prompt — see
`docs/dsh-prompts/rendered-system-prompt.md`, which opens with identity, states
the working rules, then gives the model an explicit output contract. What we
borrowed is the *structure*: a persona paragraph, hard rules in imperative voice,
a live state block, and a machine-checkable contract last.

## Provenance

`scripts/extract-dsh-prompts.mjs` pins ten upstream sources into
`docs/dsh-prompts/` every time the prompt wording is revisited — four for the
system-prompt architecture, six for the MCP layer:

| File | Upstream | Why it is here |
|---|---|---|
| `rendered-system-prompt.md` | `snapshots/session/agent-instructions/system-prompt.expected.md` | A real, fully assembled dsh system prompt — the reference for section order and tone |
| `system-prompt-architecture.md` | `docs/subsystems/system-prompt.md` | Section names, ordering and the assembly types |
| `system-prompt-package.md` | `packages/core/system-prompt/README.md` | Registration/scope semantics, overrides |
| `agent-instructions.md` | `packages/context/agent-instructions/README.md` | How workspace instructions are injected (the model we used for the `STATE` block) |
| `mcp-subsystem.md` | `docs/subsystems/mcp.md` | How dsh models MCP servers, tools, resources and instructions |
| `mcp-memory-guide.md` | `docs/user/guide/mcp-memory.md` | A shipped MCP server used end to end |
| `mcp-computer-use-guide.md` | `docs/user/guide/computer-use-mcp.md` | A second server, for browser control |
| `mcp-rendered-system-prompt.md` | `snapshots/session/browser-use-playwright-mcp/system-prompt.expected.md` | How MCP tools actually appear in a rendered prompt |
| `mcp-tool-schemas.json` | `…/tool-schemas.expected.json` | The exact tool-schema shape sent to the model |
| `mcp-cordis-config.yml` | `…/cordis.yml` | The config that wires a server in |

`docs/dsh-prompts/MANIFEST.json` records repository, ref, timestamp, byte size
and SHA-256 for each file, so "what did we base this on?" has an exact answer.

Refresh:

```bash
npm run prompts:extract
# behind a TLS-intercepting proxy:
NODE_EXTRA_CA_CERTS=/path/to/ca.crt npm run prompts:extract
```

## What we deliberately did **not** inherit

- **Tool schemas.** dsh's prompt spends most of its length describing tools
  (`read`, `bash`, `apply_patch`…). Ravi's narrator has no tools; its only
  affordance is the delta contract plus the card row.
- **Coding-assistant persona.** Replaced by the survivor-narrator persona, which
  is written to forbid the two failure modes that ruin this genre: narrating the
  player's decisions, and rescuing them for free.
- **Free-form answers.** A coding agent may answer in markdown; a narrator may
  not, because the interface renders the thread, the cards and the rail.

## Section order, and why

`buildSystemPrompt()` assembles, in this order:

1. `CHANNEL:` — scene or mind; the mind channel replaces the world's rules.
2. `prompts/narrator.rules.md` — the world's contract with the player.
3. `prompts/narrator.style.md` — the **voice** filter, adapted (MIT) from
   `anti-ai-writing`: the five diseases, specificity, no significance inflation,
   broken metre. It runs on every turn, in both languages.
4. `RHYTHM` — the director's reading of the state and the beat this turn owes
   (`src/core/rhythm.ts`). A directive, not a plot.
5. `STATE` — the numbers, clock, inventory, threads.
6. `CAST` — who wants what, fears what, and how far their private clock has run.
7. `RELATIONSHIP LEDGER` — what the player actually did to each of them.
8. `LEDGER` / `GRAPH` — facts and adjacency.
9. `contract` — the JSON shape and the rules for changing the world.

The order is deliberate: rules → voice → pacing → facts → people → output. The
model reads *what kind of turn this is* before it reads *what is true*, which is
what keeps a crisis act from arriving as a calm paragraph.

## Changing the prompt safely

1. Edit the markdown, not `prompt.ts`.
2. `npm test` — the prompt tests assert the identity line, the `STATE` block, the
   language substitution and the contract's presence.
3. Play three turns in both languages with the offline narrator (it ignores the
   prompt) and with a model (it does not): the first proves the UI, the second
   proves the contract.
