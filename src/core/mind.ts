/**
 * The mind channel's context: the inside of one head.
 *
 * The scene narrator is omniscient about the world and ignorant about the
 * player. The mind narrator is the reverse. It has exactly the player's
 * knowledge — their facts, their decisions, their trade, their own words about
 * who they are — and nothing else. No offscreen beats, no weather changing
 * without them, no truths the character has never met.
 *
 * That restriction is the feature. An inner voice that knows more than its owner
 * is not an inner voice; it is a hint system wearing a coat.
 */

import { originDigest } from './origin.ts'
import { skillsDigest } from './skills.ts'
import { decisionDigest } from './decisions.ts'
import { resolveLoc } from './loc.ts'
import type { GameState, Lang } from './types.ts'

/** The facts a person actually carries around: ranked, pinned first. */
function heldFacts(state: GameState, lang: Lang, limit = 7): string[] {
  return [...state.facts]
    .filter((fact) => fact.status !== 'resolved' && !fact.offscreen)
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.salience - a.salience)
    .slice(0, limit)
    .map((fact) => `· ${resolveLoc(fact.text, lang)}`)
}

export function mindDigest(state: GameState, lang: Lang): string {
  const facts = heldFacts(state, lang)
  const decisions = decisionDigest(state, lang)
  const body = state.player.conditions
    .map((condition) => resolveLoc(condition.title, lang))
    .join(', ')

  return `INNER VOICE — the only knowledge allowed in this channel

WHAT THE CHARACTER ACTUALLY KNOWS
${facts.length ? facts.join('\n') : '· almost nothing yet — and that is the truth of it'}
${decisions ? `\nWHAT THEY DID (and cannot pretend otherwise)\n${decisions}` : ''}
${body ? `\nWHAT THE BODY IS SAYING\n· ${body}` : ''}

WHAT THEY DO NOT KNOW — never assert any of it
· anything happening outside this head right now: offscreen events, who is
  moving where, what the weather did while they were thinking
· any name, place or cause that is not in the list above
· the future, and what other people intend

HOW THIS VOICE TALKS
- In the player's own register: the temperament, the vocabulary, the class and
  the habits described below. A blunt person thinks in blunt sentences; a trained
  engineer thinks in measurements and failure modes and notices the brace that is
  missing.
- It argues with itself. It can be wrong, unfair, tired, or cowardly — but it
  cannot be omniscient.
- It may combine two known facts into an inference, and it must mark the
  inference as one («شاید»، «یعنی اگر…»), never as a fact.
- The last line is a question the player cannot answer without acting.

${originDigest(state, lang)}

${skillsDigest(state, lang)}`
}
