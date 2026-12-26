# Keeping the world independent (and remembering things)

The problem behind the request: an LLM narrator is agreeable. Left alone it turns
every NPC into a vending machine for the player's plan, and it forgets the name of
the man from three turns ago. Two separate failures, so two separate systems.

## 1. The fact ledger — nothing important is allowed to be forgotten

`src/core/memory.ts`

A fact is a first-class object in the save file:

```ts
{ id, text: {fa, en}, kind: 'clue'|'insight'|'promise'|'secret'|'fact',
  status: 'open'|'known'|'resolved', salience: 0-100, links: string[], pinned?: true }
```

- **Every turn ends with a ledger.** The narrator is required by the output
  contract to record what must not be forgotten, and the prompt always carries the
  top 14 facts by `(pinned, unresolved, salience, recency)`. Pinned entries never
  fall out, no matter how long the session runs or how the context is trimmed.
- **Identity is meaning, not id.** `factKey()` normalises the text, so the same
  clue arriving twice merges (keeping the higher salience and the union of links)
  instead of duplicating.
- **Facts are edges.** A clue with no `links` is flagged in the prompt as
  `unconnected facts (link them next turn)` — an unconnected clue is a clue that
  will be forgotten, so the prompt treats it as an error to correct.
- **Retirement is explicit.** `resolveFacts` closes an entry, keeps it on the
  record, and drops its salience, so a spent thread stops crowding the prompt.

## 2. The cast — small machines, not costumes

`src/core/agents.ts`

```ts
Character { id, name, role, speech, wants, fears, secret?,
            agenda: { title, progress 0-100, onComplete, targetId }, presence, pull }
```

- **Drives are immutable to the model.** The narrator receives them and may report
  what a character *does*; it has no delta field that can rewrite `want`/`fear`.
- **A private clock runs every scene turn.** `tickAgendas()` advances each clock —
  3 points offstage, 2 onstage, +1 when the scene's threat is high. That clock is
  the character's own life continuing while the player is elsewhere.
- **A completed clock acts, unprompted.** At 100 the agenda fires: its
  `onComplete` line becomes a **pinned fact** wired into the graph, and a system
  line lands in the thread. Karim moves the barrels whether or not the player is
  watching; Mira decides to go to the well alone.
- **Speech is part of the character, not the mood.** `speech` describes register
  and tics ("when she lies she opens with 'honestly'"), which is what makes an NPC
  recognisable across scenes.
- **Presence and pull are the only levers** the narrator gets: arrive, leave,
  push harder toward the player, nudge the clock.

## 3. The scene graph — why nodes and edges were the right instinct

`src/core/graph.ts`

Nodes: **characters, open threads, live facts**, plus stubs for any place or item
they point at. Edges: `involves`, `hints`, `opposes`, `owes`, `at`, `holds`.

The graph is derived, not authored twice: declared edges + fact links + thread
links are merged and deduplicated, so a clue that names two people automatically
connects them. It feeds three consumers:

| Consumer | Shape |
|---|---|
| Prompt | a compact adjacency list, `mira —hints→ the-bus` |
| Mind sheet | a deterministic radial SVG (cast inner, threads middle, facts outer) |
| Reducer | dangling-fact detection and neighbour queries |

Deliberately **not** a simulation engine: no physics, no pathfinding, no NPC
memory of every conversation. What is simulated is *intent* (clocks) and
*connectedness* (edges) — the two things a narrator reliably gets wrong.

## 4. Threads that merge and die

`src/core/missions.ts`

`open → active → merged(into) / done / failed / expired`

- **Merging** is preferred over inventing a near-duplicate thread: the absorbed
  thread keeps its row in the right rail, dashed, with `↳ merged into: …`, and the
  host inherits its urgency and links. Nothing vanishes from the player's map.
- **Expiry is on the clock**, not on the model's whim: a thread may carry
  `expires: {day, time}` and the reducer sweeps every turn — walk past noon
  without water and the ration thread closes itself.
- The rail sorts live threads first, spent ones dimmed at the bottom, so the eye
  reads "what is still pulling at me" first.

## 5. The mind channel

`prompts/narrator.mind.md`, `src/core/turn.ts`

A third button next to inventory and status. Mechanically it is a channel flag,
and the flag is enforced, not just asked for:

- **The scene pauses**: no clock movement, no drift, no agenda ticks, no condition
  expiry.
- **The world is not editable**: `sanitiseMindDelta()` keeps only `vitals`, `facts`
  and `resolveFacts` from whatever the model returns. A model that tries to hand
  out a weapon inside the player's head is silently ignored.
- **The output is insight**: new facts of kind `insight`, wired to nodes. Insight
  narrows the search; it never opens the door.
- **It costs something**: `mind` and `stamina` drop per exchange.

## What is still prompt-level, honestly

- Drive adherence is instructed, not proven. The reducer can stop a character's
  drives from being *rewritten*, but it cannot stop the narrator from writing a
  line that ignores them. The defence is the CAST section in the prompt plus a
  cast digest that is impossible to skim past.
- Edge discovery depends on the model declaring links. The `unconnected facts`
  nudge is the pressure that makes it happen, not a guarantee.
- No contradiction detection yet: if the narrator says the canteen is full while
  the ledger says empty, the numbers still win (state is authoritative) but the
  prose can drift.

## Natural next steps

1. **Agenda consequences as data**: give each agenda an `onComplete` delta, so a
   completed clock can close or open threads mechanically.
2. **Salience decay**: drop 1 point per turn for unpinned facts, so the ledger
   reflects what the character would actually still be turning over.
3. **Knows-about-you subgraph**: a directed edge per character recording what they
   have learned, which turns "who sold me out" into a query.
4. **Contradiction pass**: diff new facts against the ledger's stable entries and
   surface a system line instead of letting the prose lie.
