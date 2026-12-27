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

## The identity document

`prompts/ravi.system.md` is the project's own system prompt — not an adaptation of
dsh's, not a template. It states who راوی is, and the thirteen laws that make the
game a game rather than an improv session:

- the two seats (the player commands, the world decides),
- **adjudicate, never obey** — and the rule that neither a typed success nor a
  typed refusal is allowed,
- free speech as the primary instrument (`باز می‌کنم در را` is an attempt, not a
  fact),
- capability, in order: body → bag → place → other people → clock,
- information: the character cannot know what was never told to them,
- failure is content (reveal, escalate, or close a door — never "nothing happens"),
- the cast's own logic, memory as law, pacing is not the narrator's to invent,
- the player can lose, and there is no plot armour,
- language and form, and the short list of things never to write.

Everything after it in the assembled prompt is a working part of that law.

## The imagery law

`prompts/narrator.style.md` opens with **Make it visible** — the rule that the
narrator owes the player one picture per turn: a place with a landmark, light with
a source, two senses rather than five, and the world reacting instead of the
character's feelings being named. The body is the camera, verbs carry the picture,
and the test is whether the turn could be sketched. It is the first section after
the channel block on purpose: a dry narrator is a broken narrator, and the rest of
the rules (rhythm, ledger, contract) only matter if the scene is visible.

The offline narrator is held to the same bar by different means: every fixture
carries a body event and a concrete observation, and `pickFresh` refuses to reuse
the previous line, so a session without a model never repeats an image.

## What the world tells the narrator, and what it refuses to

Two sections were added so that the player stops being the centre of the story:

- **GEAR** — every owned thing's real behaviour (a G3's mass, magazine, recoil
  and cold sensitivity), plus the one line of truth the player has actually
  verified. It carries an explicit ban on numbers, bars and percentages, and on
  narrating an undiscovered fault as known.
- **WORLD NOW** — attention, live consequences with their age, and the offscreen
  beats, followed by the rules: these exist whether or not the player looks; you
  may not write that nobody heard; the world keeps its own answer when the
  player's plan presupposes something false.

When the player handles gear, an **INSPECTION** block is appended: the engine's
finding, whether it was hidden until the bolt was worked, and the instruction to
show the discovery in the hands.

## The mind channel is inside one head

`mind` assembles a different document. After the shared rules and style, a
`COMPETENCE` section lists the character's levels and their evidence, and
`mindDigest` supplies an `INNER VOICE` block: the facts the character actually
holds, what they did, what the body is saying, an explicit **WHAT THEY DO NOT
KNOW** list (offscreen beats, unknowns, other people's intentions), and the voice
law — the player's own register, marked inference, never omniscient.

The world sections are excluded: `WORLD NOW`, `GEAR`'s hidden state, offscreen
beats and the discovery brief do not appear in the head. An inner voice that
knows more than its owner is a hint system wearing a coat.

## Section order, and why

`buildSystemPrompt()` assembles, in this order:

0. `prompts/ravi.system.md` — identity and the laws of the table.
1. `CHANNEL:` — scene or mind; the mind channel replaces the world's rules.
2. `prompts/narrator.rules.md` — the world's contract with the player.
3. `prompts/narrator.style.md` — the **voice** filter, adapted (MIT) from
   `anti-ai-writing`: the five diseases, specificity, no significance inflation,
   broken metre. It runs on every turn, in both languages.
4. `RHYTHM` — the director's reading of the state and the beat this turn owes
   (`src/core/rhythm.ts`). A directive, not a plot.
5. `CHECK` — the engine's adjudication of this attempt: band, odds, roll,
   modifiers, outcome (`src/core/resolve.ts`). Scene turns only; the mind channel
   does not roll.
6. `IMPROV` — the right to invent: how many new canonical details this turn may
   carry, and which references in the player's input the world has not defined
   (`src/core/improv.ts`). Scene turns only.
7. `STATE` — the numbers, clock, inventory, threads.
8. `WHO THE PLAYER IS` — the origin form's five answers (`src/core/origin.ts`),
   marked as never overriding `STATE`. — who wants what, fears what, and how far their private clock has run.
9. `RELATIONSHIP LEDGER` — what the player actually did to each of them.
10. `LEDGER` / `GRAPH` — facts and adjacency.
11. `contract` — the JSON shape and the rules for changing the world.

The order is deliberate: law → channel → rules → voice → pacing → verdict →
permission to invent → facts → who you are → people → output. The
model reads *what kind of turn this is* before it reads *what is true*, which is
what keeps a crisis act from arriving as a calm paragraph.

## Changing the prompt safely

1. Edit the markdown, not `prompt.ts`.
2. `npm test` — the prompt tests assert the identity line, the `STATE` block, the
   language substitution and the contract's presence.
3. Play three turns in both languages with the offline narrator (it ignores the
   prompt) and with a model (it does not): the first proves the UI, the second
   proves the contract.
