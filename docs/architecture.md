# Architecture

## The one loop

```
player action ──► prompt assembly ──► narrator (model | offline) ──► reply parser
                                                                        │
                        new state ◄── reducer (clamp, merge) ◄── delta ──┘
```

Every turn is that loop and nothing else. The UI never calls a model directly,
and the model never touches the persisted state — it only *proposes* a delta.

### Why a delta protocol

A free-form reply is unusable as game state. A structured one is unusable if the
model is creative about the schema. So:

- `prompts/narrator.contract.md` defines one JSON object per turn: `narration`
  (mandatory) plus an optional `delta`.
- `src/core/parse.ts` accepts fenced JSON, bare JSON with prose around it, and
  plain prose (narration-only). It scans for the first *balanced* object, ignoring
  braces inside strings, and coerces every field it understands.
- `src/core/engine.ts` applies the coerced delta: vitals are deltas clamped to
  0–100 with a ±25 per-turn ceiling, item quantities merge by id, unknown relation
  and mission ids are ignored, temporary conditions tick down and expire.
- `src/core/turn.ts` also applies *drift* (hunger, thirst, stamina) so pacing does
  not depend on the model remembering to do it.

Numeric authority therefore lives in code, and the model keeps the only thing it
is actually good at: prose and consequence.

## Layers

| Layer | Files | Rule |
|---|---|---|
| Domain | `src/core/types.ts` | Plain JSON shapes. No React, no fetch. |
| Engine | `engine.ts`, `parse.ts`, `turn.ts`, `offline.ts` | Pure functions plus one async orchestrator. Deterministic given a seed. |
| Transport | `transport.ts`, `server/raviApi.ts` | Two adapters (proxy, direct) behind one `NarratorTransport` type. |
| Presentation | `src/ui/*` | Reads `GameState`, emits intents (`send`, `pickCard`, `jumpTo`). |

`src/core` has no imports from `src/ui`, and the transport is injected into
`runTurn`, which is what makes the whole game testable in Node without a browser
or a network.

## The offline narrator

`src/core/offline.ts` is not a stub. It is:

1. the fallback that keeps a session playable with no provider,
2. the fixture that makes turn tests deterministic,
3. the reference implementation of the reply shape (it returns a real delta,
   including replacement action cards).

Its output is a function of `(seed, turn, input)`, so a bug is reproducible.

## State and persistence

`GameState` is one object; the shelf is one index plus one key per session in
`localStorage` (`ravi.sessions.v2` / `ravi.session.v2:<id>`). Provider settings are
a separate key that deliberately excludes the API key.

Two rules about that shelf, both learned the hard way:

* **a reload never opens a run for you.** The boot path starts a new session and
  shows the form; reopening yesterday's story is a click in the sidebar. An earlier
  build restored the newest run on load, and the first thing a player saw was
  hundreds of words of a story they did not remember opening;
* **`v1` is dead.** Those keys were written by builds whose prose could come from a
  scripted stand-in narrator, so they are ignored rather than migrated. Content is stored as `{fa, en}` pairs, so the language switch never
rewrites state — and a test asserts every seed string has both sides.

## An empty world, written by the narrator

There is no world-building module, and that is the design. `content.ts` returns an
empty state; `openings.ts`, `worldgen.ts`, `NAME_POOL`, the gear catalogue and the
event table are gone. The form is the only authored thing in a session, and the first
paragraph — plus the delta that records the place, the hour, the weather, the cast,
the objects and the first event — is the model's.

The engine's job is to keep that invention honest: `applyDelta` records it, `names.ts`
refuses a duplicate person or place, `kit.ts` tracks wear without a spec sheet,
`chronicle.ts` compacts long sessions without losing the beginning.

The authored demo world (one companion, one foreman, one ration clerk, a rifle in the
bag) lives in `src/test/fixture.ts` and is imported only by tests. It is a fixture:
fixed ids and fixed prose are what a test wants and what a game must not have.

## Where a save lives

`localStorage`, keyed by origin — nothing else. `ravi.sessions.v2` is the shelf (id,
title, turn, day, time, place, updatedAt), `ravi.session.v2:<id>` is one run, and
`ravi.settings.v2` holds the provider route and model (never the key unless the
player ticks "remember"). The published page, the dev server and a `file://` copy are
three different origins and therefore three different shelves.

Because that is the whole database, the shelf owns its own way out: `exportSessions`
writes every run into one JSON file, `importSessions` reads one back, and the merge
rule is "the newer run wins", so importing an old backup can never rewind a session
that has moved on. The form lists the saved runs too, since a modal over the sidebar
would otherwise make a returning player retype who they are.

## Where the DeepSeek Harness plugin plugs in

The presentation layer is written so the dsh shell can mount it without changes:
`App` takes its data from `useGame()`, which is the only module that knows about
transport and storage. The dsh client plugin replaces that one module (transport →
Cordis service, storage → session store) and registers the same React tree in a
`conversation.session` view slot. See `docs/dsh-plugin.md`.
