# Resolution — the player commands, the world decides

Typing is the main instrument of this game. The action cards are affordances, not
a menu: anything a person in that body could attempt is legal input. But a command
is not a result. `باز می‌کنم در را` does not open the door — it *tries*.

This document describes the machinery that makes that true, and the prompt law
that keeps the narrator honest about it (`prompts/ravi.system.md`, §2 and §4).

## The shape of a turn

```
player types (or clicks a card)
        │
        ▼
classify        say / do / move / use / observe            src/core/resolve.ts
        │
        ▼
odds            base + body + ground + bag + people + knowledge
        │
        ▼
roll            hash(seed : turn : input) → 0..1   (deterministic, replayable)
        │
        ▼
outcome         success | partial | failure
        │
        ▼
CHECK block  →  prompt  →  narrator writes *how*, never *whether*
        │
        ▼
reducer      charges the cost even if the prose lied (turn.ts)
```

## Odds

The base depends on the kind of attempt (looking around is easier than forcing a
door). Everything after that is a modifier with a reason attached, in both
languages, so the game can explain itself:

| Source | Example | Effect |
| --- | --- | --- |
| body | stamina < 35, health < 40, mind < 32, a bad condition | −0.06 … −0.09 each |
| ground | threat 3 / 2 / 0 | −0.12 / −0.06 / +0.05 |
| bag | using something the inventory does not hold | −0.22 (and +0.06 when held) |
| people | stance ≤ −40 / ≤ −15 / ≥ 40 with the person you address | −0.12 / −0.05 / +0.08 |
| absence | naming someone who is not in the scene | −0.10 |
| knowledge | naming a live thread you are working on | +0.05 |
| ledger | four or more live clues | +0.03 |

Clamped to 0.08–0.97. Bands: `sure` ≥ 0.85, `likely` ≥ 0.64, `risky` ≥ 0.40,
`desperate` below.

## The roll

`hash(seed:turn:input)` — the same seed, turn and text always give the same
number, so a session replays exactly and every test is a statement about state
rather than luck.

- `roll < odds` → **success** (a `sure` band is always a success: no dice for
  looking around)
- `roll < odds + (1−odds)·0.45` → **partial**
- otherwise → **failure**

## What it costs

Nothing is free, including success: minutes pass (say 3, observe 5, do 10, use 2,
move 25) and the body pays. Failure pays more — 1.6× the clock, extra stamina, and
at threat ≥ 2 a bump in threat for a loud attempt.

## Why the model cannot cheat

The `CHECK` block is in the system prompt with the outcome in capitals, the
modifiers that produced it, and an explicit instruction that the result is not a
suggestion. That is the honest half.

The enforced half is in `runTurn`: when the outcome is `partial` or `failure`, the
reducer applies the time and body cost **after** the model's delta, regardless of
what the prose claimed. The narrator never charges the bill — an earlier build had
the offline fallback moving the clock too, which billed every failure twice; the
cost has exactly one owner now, and `resolve.test.ts` guards it. and appends a system line to the thread naming the reason
(`نشد — چیزی که میخواهی همراهت نیست`). A narrator that writes a clean success on a
failure band produces a scene that contradicts itself, and the visible price tag
is what makes that contradiction visible instead of silent.

## Failure is content

The prompt's rule, and the offline narrator's fixture, agree on three obligations
for a failure: it must name the **specific** thing that stopped the attempt, it
must cost something the player can see, and it must leave a different route open.
A failure that produces none of the three is a bug — retry the scene, not the roll.

## Where it lives

| File | Job |
| --- | --- |
| `src/core/resolve.ts` | classification, odds, roll, cost, `CHECK` text, player-facing verdict line |
| `src/core/turn.ts` | computes the attempt, passes it to the prompt, enforces the cost after the model |
| `src/core/offline.ts` | failure prose that is specific, and no clean success when the check said otherwise |
| `prompts/ravi.system.md` | the law: adjudicate, never obey; capability; information; failure is content |
| `prompts/narrator.contract.md` | how `CHECK` maps onto the JSON answer |
| `src/core/__tests__/resolve.test.ts` | 15 tests, including "the narrator lies, the body still pays" |

## Known limits

- Classification is lexical. A cleverly worded attempt can be misread (`use` vs
  `do`). The model still gets the raw text, so a misclassification degrades the
  *odds*, not the fiction — and the modifiers are named in the prompt, which lets
  the narrator explain an odd result instead of contradicting it.
- Odds are quantitative but the player never sees a number. We deliberately do not
  show a success percentage: a visible probability turns the game into a
  calculator, and a hidden one keeps it a story.
- The mind channel is not rolled at all. The world is paused there; thinking
  cannot fail, it can only cost.
