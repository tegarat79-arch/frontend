---
name: ravi-voice
description: Use on any line of Ravi prose — narration, card titles and descriptions, system asides, mind-channel replies — in Persian or English. The final filter before text reaches the player. Adapted (MIT) from anti-ai-writing by Artem Novitckii.
---

# Ravi voice

The goal is not "don't sound like AI". Chasing a negative gives you beige. The
goal is: **sound like one specific person who has thought about this and has
something to say.** Specificity is the moat. Voice is the moat.

Spirit beats letter. If a rule here makes the sentence worse, break it — but know
which rule you broke and why.

## Run order

1. Write the scene. Get the facts and the beat right.
2. Run the **five diseases** pass.
3. Run the **specificity** pass.
4. Run the **rhythm** pass out loud, in your head, in both languages.
5. Ship. No summary paragraph.

## The five diseases

Name the disease and the fix is obvious. If you cannot name it, read the line
aloud — the disease becomes audible.

| Disease | Tell | Fix |
| --- | --- | --- |
| **Vagueness compression** | describes a category, not a thing | name the object, the number, the time |
| **Significance inflation** | treats a normal fact as a turning point | state the fact, let the player weigh it |
| **Hedged confidence** | has a position but will not commit | commit or cut the sentence |
| **Rhythmic flatness** | every sentence the same length | put a four-word sentence after a long one |
| **Borrowed authority** | sounds like a keynote, not a person | say it the way you'd say it to one person, in a doorway, quietly |

## Specificity

A paragraph carries at least one concrete thing: an object you could pick up, a
distance, a time, a name, a price, a smell with a cause. Atmosphere with no
object is fog. Two objects in a row with no action is an inventory — one is the
rule, not three.

Persian leans on abstract nouns more than English does (`سنگینی`, `حس`, `فضا`).
Translate them into the physical: not «سنگینی ترس» but «دستت میلرزد و کلید را
دو بار میاندازی».

## Rule priority

**Accurate > Clear > Specific > Voiced > Stylish.** Never sacrifice the truth of
the state for a good sentence. A boring true line beats an elegant vague one, and
the ledger is watching.

## Bilingual discipline

- Both languages carry the **same meaning**, not the same shape. Persian may take
  three clauses where English takes one — that is rhythm, not drift.
- Persian: no ZWNJ errors in compound words (`میشود`, `بیآنکه`, `هیچکدام`), no
  Arabic ي/ك where Persian ی/ک belongs.
- English: no em-dash pile-ups, no `—` as a personality, no "isn't just X, it's Y".
- Names of places and people must match across languages so the rail and the graph
  can follow the scene.

## What is never in a Ravi line

- Moralising, theme statements, "in this world…"
- Camera directions ("you see yourself…") or telling the player what they think
- Numbers that contradict STATE, cards that contradict the scene
- Recap paragraphs. The ledger is the recap; the prose is the present.
- Emoji, hashtags, bullet lists inside narration

## The offline narrator is held to the same standard

`src/core/offline.ts` is not a placeholder. If the model is unreachable the player
still reads these lines, so they get the same five passes. A weak fallback line is
a weak game, not a degraded one.
