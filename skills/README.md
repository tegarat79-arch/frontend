# Skills — the craft rules Ravi is written by

These are the writing skills the project runs on. They exist so that whoever —
or whatever — writes the next scene, card or line of narration does it the same
way. They are also the reference for the prompt sections in `prompts/`: the
`style` section is the runtime copy, these files are the readable source.

## What is here

| Skill | Adapted from | Used for | Runtime copy |
| --- | --- | --- | --- |
| [`ravi-voice`](ravi-voice/SKILL.md) | `anti-ai-writing` by Artem Novitckii (MIT) | every line of narration, every card title, every Persian sentence | `prompts/narrator.style.md` |
| [`ravi-scene`](ravi-scene/SKILL.md) | `storytelling` by Artem Novitckii (MIT) | structuring a scene: but/therefore beats, open loops, the turn | `prompts/narrator.rules.md` |
| [`ravi-rhythm`](ravi-rhythm/SKILL.md) | written for this repo | deciding *which* beat a turn needs, without a random table | `src/core/rhythm.ts` |

## Vendored originals

`skills/vendor/content-skills/` holds the two upstream `SKILL.md` files verbatim,
plus their license, so the adaptation below is auditable against the source:

- `storytelling.SKILL.md`
- `anti-ai-writing.SKILL.md`
- `LICENSE` (MIT, © 2026 Artem Novitckii)

Upstream: <https://github.com/artemnovitckii/content-skills>, head
`1c6e909c975b15d80f6ffcb0e2b60904b7da6656`.

The originals are written for creator content — reels, carousels, newsletters.
Ravi took the parts that survive the move: the but/therefore engine, the five
diseases, specificity over atmosphere, no significance inflation, broken rhythm.
It deliberately dropped the parts that do not: hooks, CTAs, "engagement", the
spoken-script subset, hashtags, and anything that assumes the reader is scrolling.
A 30-second reel hook and a second-person apocalypse scene are not the same
problem.

## Why skills instead of just prompting

Because the rules are the product. The narrator's voice decides whether this feels
like a game written by a person or a model clearing a queue. Putting the rules in
files keeps them reviewable, testable in prose, and portable to any other agent
working in this repo — while `src/core/prompt.ts` is the only place that has to
know how they reach the model.

MIT notice for the adapted material is in `skills/vendor/content-skills/LICENSE`.
