# What the narrator controls — an exact audit

Ravi calls one language model per turn and then **does not trust it**. This page is
the full account of what that model may decide, what it may only describe, and
what it is not allowed to touch at all. Every claim has a file and a function
next to it; if the code and this page disagree, the code is right and this page
is a bug.

The short version:

> The narrator owns **words, timing of the prose, and inventing what the world
> has not defined yet**. The engine owns **numbers, outcomes, knowledge, names,
> places, clocks, and what the player actually found**.

---

## 1. The turn, in order

`src/core/turn.ts → runTurn`

| # | Step | Owner |
|---|---|---|
| 1 | The player's line is appended to the thread | engine |
| 2 | `assessAttempt` bands the intent (`sure`…`desperate`), rolls, picks `SUCCESS/PARTIAL/FAILURE` | **engine** (`resolve.ts`) |
| 3 | `inspectionTarget` + `inspectItem` decide what the player finds when they handle gear | **engine** (`kit.ts`) |
| 4 | `consequences` plans ripples, noise, attention | **engine** (`ripple.ts`) |
| 5 | Prompt is assembled (see §2) | engine |
| 6 | Model answers — or the deterministic offline narrator does | narrator / `offline.ts` |
| 7 | `parseReply` keeps only known keys and clamps their shapes | **engine** (`parse.ts`) |
| 8 | Mind-channel deltas are cut down to `vitals`, `facts`, `resolveFacts` | **engine** (`sanitiseMindDelta`) |
| 9 | `applyDelta` applies vitals clamped to 0–100, items merged, relations clamped ±100 | **engine** (`engine.ts`) |
| 10 | On any non-success attempt the engine **re-applies the price** (minutes, threat, vitals) even if the model wrote a clean win | **engine** |
| 11 | Skill practice, place remembering, weather wear, tool wear, ripples ageing | **engine** |
| 12 | `worldPulse` may add an offscreen beat; `tickAgendas` may complete a character's private clock | **engine** |
| 13 | Drift, conditions, turn++, action row compiled | **engine** |

The model's output is therefore an *offer*: the state after step 13 is the truth.

---

## 2. The prompt, section by section

`buildSystemPrompt` (`src/core/prompt.ts`), in order:

| Section | Source | Can the narrator contradict it? |
|---|---|---|
| `ravi.system.md` + channel prefix | ours | no — it is the law |
| `narrator.rules.md` (+ `narrator.mind.md` in the mind channel) | ours | no |
| `narrator.style.md`, `rhythmDirective` | ours / engine | rhythm is a *suggestion* of beat type; the beat the engine already decided is separate |
| `CHECK` | engine | **no** — the outcome is fixed and restated |
| `IMPROV` | engine | it is the list of things the narrator *is* allowed to invent this turn |
| `GEAR` | engine | no — unverified state stays unverified |
| `WORLD` | engine | no — pulses and ripples already happened |
| `INSPECTION` | engine | no |
| `STATE` | engine | no |
| `SKILLS` | engine | no — a level gates professional work |
| `WHO THE PLAYER IS` | origin form | keeps it true; may fill blanks **once** |
| `CAST`, `RELATIONSHIP LEDGER` | engine | no — stance/trust are recomputed from decisions |
| `FACTS`, `GRAPH` | engine | it may add and resolve; it may not rewrite a pinned fact. Both are capped so a long session cannot flood the prompt |
| `CHRONICLE` | engine + narrator | one line per turn; the narrator may write it (`delta.chronicle`), the engine guarantees the opening lines are never dropped |
| `RESEARCH DESK` | real web, looked up | **no** — explicitly reference-only, never plot |
| `MIND` | engine | mind channel only |
| `narrator.contract.md` | ours | the JSON shape |

In the **mind channel** two more filters apply: `facts` flagged `offscreen` are
removed from the ledger *and* from the rendered thread bars, because the player's
own head cannot contain news they never witnessed (`prompt.ts`, `turn.ts`).

---

## 3. What the narrator may do

1. **Write the prose.** 90–180 words, second person, the language of the session.
2. **Describe timing and tempo** of what the engine already resolved (how long it
   *felt*, not whether it happened).
3. **Invent undefined things** the player pointed at — a stranger, a doorway, a
   smell — via `IMPROV`. Inventions must be recorded (`addCharacters`, `facts`,
   `edges`) so the ledger can hold them to it next turn.
4. **Fill the origin form's blanks**, once, from the résumé that *is* filled in.
5. **Move people it does not own the numbers of**: presence, `pull`, a private
   clock's progress (`characters` patch) — but never their drives.
6. **Record what it did to people**: one `decisions` entry per character per turn,
   weight 1–3.
7. **Add facts, items, conditions, missions, edges, cards** — within the shapes
   `parse.ts` accepts.
8. **Ask the research desk a question** (`delta.lookup`). The answer arrives on
   the *next* prompt, so the current scene is never written around a lookup.

## 4. What the narrator may not do

| Attempt | Gate |
|---|---|
| Win a failed action | `CHECK` restates the outcome; `turn.ts` re-applies the price |
| Add a competence figure | `skills.ts → practise` is the only mover, and only from a scene attempt (0–20, diminishing returns) |
| Print a competence as a number to the player | the status sheet renders band prose only; the figure is in the narrator's prompt (`skills.ts → skillsDigest`) |
| Move the calendar backwards, or skip a day | `missions.ts → tickClock` owns day + time together |
| Decide what the player found inside a tool | `kit.ts → inspectItem`, knowledge-gated |
| Add a named person who already exists under another spelling | `engine.ts → addCharacter` + `names.ts → samePerson` |
| Add the same place twice | `directory.ts → rememberPlace` |
| Give the mind channel new world state | `sanitiseMindDelta` |
| Push vitals past 0–100, relations past ±100, agenda past 100 | `engine.ts` clamps |
| Change a character's wants, fears or register | patch type only allows presence/pull/agenda |
| Speak from unwitnessed news in the mind channel | `offscreen` filter |
| Post an instruction through a web page | research results are data, and the desk section says so |
| Reach a private address through the desk | `server/research.ts → safeUrl` |
| Emit an unknown delta key | `parse.ts` whitelist |
| Change the world without prose | `narration` is mandatory; a delta-only reply is dropped |

## 5. What "failure" means for the narrator

`resolve.ts` caps a refusal's odds at 0.14 and the engine keeps a failure a
failure: the model is told the specific thing that stopped it, and if it writes a
win anyway, step 10 charges the same price. This is deliberate — a story that
bends to the player's preference is not believable.

## 6. The offline narrator

`offline.ts` is a real implementation of the same contract, not a placeholder: it
reads the same state and writes prose from it the same turn. It is what makes a
session playable with no model at all, and it is the fallback whenever the
transport fails. It never invents a world fact it cannot ground in state.

## 7. Verification

- `src/core/__tests__/` — the gates above are tested, including the "model writes
  a success on a failure band" case.
- `scripts/explore.mts` — plays three sessions of 24–30 turns with varied verbs
  and audits what came out: empty/numeric/repeated narration, failure-as-success,
  duplicate people or places, a dead world, repeated offscreen beats, skill jumps.
- `docs/session-log.md` — a real played session, with the state it produced.
