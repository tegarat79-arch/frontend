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

`scripts/extract-dsh-prompts.mjs` pins four upstream sources into
`docs/dsh-prompts/` every time the prompt wording is revisited:

| File | Upstream | Why it is here |
|---|---|---|
| `rendered-system-prompt.md` | `snapshots/session/agent-instructions/system-prompt.expected.md` | A real, fully assembled dsh system prompt — the reference for section order and tone |
| `system-prompt-architecture.md` | `docs/subsystems/system-prompt.md` | Section names, ordering and the assembly types |
| `system-prompt-package.md` | `packages/core/system-prompt/README.md` | Registration/scope semantics, overrides |
| `agent-instructions.md` | `packages/context/agent-instructions/README.md` | How workspace instructions are injected (the model we used for the `STATE` block) |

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

## Changing the prompt safely

1. Edit the markdown, not `prompt.ts`.
2. `npm test` — the prompt tests assert the identity line, the `STATE` block, the
   language substitution and the contract's presence.
3. Play three turns in both languages with the offline narrator (it ignores the
   prompt) and with a model (it does not): the first proves the UI, the second
   proves the contract.
