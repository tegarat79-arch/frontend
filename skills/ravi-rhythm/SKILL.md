---
name: ravi-rhythm
description: Use when deciding what a turn needs — complication, revelation, escalation, breather, closure or turn — and when changing src/core/rhythm.ts, the action-card compiler, or any place that would be tempted to hard-code an event or draw one at random.
---

# Ravi rhythm

Events are not a table and not a dice roll. Every turn the director reads the
state and says what the story owes. Deterministic in, deterministic out — the same
state always yields the same beat, which is why it can be tested and replayed.

## The inputs (all state, nothing random)

| Signal | Where it comes from | What it means |
| --- | --- | --- |
| `threat` | `state.scene.threat` 0–3 | immediate danger |
| `openThreads` | missions not `merged/done/failed/expired` | how many wants are in the air |
| `liveClues` | facts not `resolved` | how much unspent information the player holds |
| `quiet` | turns since the last `kind: 'fact'` entry | how long nothing has happened |
| `deadlineIn` | nearest `mission.expires` in minutes | how close the wall is |
| vitals | health/stamina/mind gaps | the body pressing on the story |

`tension = threat·16 + deadline + crowding + injury + exhaustion + despair`,
clamped 0–100. `act` follows from tension and turn number.

## The beat rules, in priority order

1. **No open threads** → `revelation`. The story must hand out a direction.
2. **Four or more open threads** → `closure`. Nobody carries seven wants.
3. **Deadline within 90 minutes** → `escalation`. The wall is visible.
4. **`quiet >= 4`** → `complication`. Something has to break.
5. **Many clues, few threads** → `revelation`. Reread, don't add.
6. **Tension ≥ 72** → `turn` if it peaked last turn, else `escalation`. Two
   peaks in a row is noise.
7. **Tension ≤ 22 and quiet ≥ 2** → `breather`. Let the next blow have room.
8. Otherwise → `complication`.

Each rule is a property of the state. Adding a rule means adding a test in
`src/core/__tests__/director.test.ts` that constructs that state.

## What the beat is not

- It is **not** a plot. It says what a turn should cost, never what happens.
  "Make the price of water visible" is a beat; "the reservoir is poisoned" is the
  model's job.
- It is **not** a per-turn command. The player's action decides the subject; the
  beat decides the cost. If the two conflict, the player wins the subject.
- It is **not** random. No `Math.random()`, no `seed % 5`, no "variety" shuffle in
  `rhythm.ts`. The seed exists for reproducible *prose*, not for *pacing*.

## Action cards are compiled, not authored

`src/core/cards.ts` builds the row out of entities that actually exist: present
characters (with their stance, their secret, their threat), live threads (with
title, place, deadline), usable inventory (water when thirst is high, meds when
wounded, a weapon when threat ≥ 2), the highest-salience live clue, and the scene
itself. Scores decide the cut to five; scene affordances guarantee at least three.

Consequences of that design, to keep:

- A card's `prompt` is written from the entity — so it cites real names, real
  places, real deadlines, and the player can send it unedited.
- A card may carry a `cost` string that is also true (a deadline, a dose, trust).
- The model may replace the row; when it does not, this compiler runs on the
  **post-turn** state, so the deck can never disagree with the world.
- The offline narrator emits **no** cards at all, for the same reason.

If you are about to add a constant list of cards, events or "flavour" lines chosen
by index, stop: that is the pattern this project exists to avoid. Derive it from
state, or leave it out.
