/**
 * The research desk, as the game sees it.
 *
 * The narrator may ask a real-world question (`delta.lookup`). The answer is
 * fetched outside the turn, so the prose never waits for the network, and it is
 * kept in a short list on the state: it is reference material, not world state,
 * and it decays — six entries, oldest dropped first.
 *
 * Two boundaries hold here:
 *   - a note is never a fact. It goes in a `RESEARCH DESK` section, not the
 *     ledger, so the story cannot be rewritten by something a web page said.
 *   - the character still has to learn it in the scene. The digest says so, and
 *     the mind channel gets the same list for the same reason: the player's own
 *     head may only hold what the character knows.
 */

import type { Lang, ResearchNote } from './types.ts'

/** Keep it small: every entry is paid for on every prompt. */
export const DOSSIER_LIMIT = 6

export function addNote(
  dossier: ResearchNote[] | undefined,
  note: ResearchNote | undefined,
): ResearchNote[] | undefined {
  if (!note?.answer?.trim()) return dossier
  const kept = (dossier ?? []).filter((entry) => entry.query !== note.query)
  return [...kept, { ...note, answer: note.answer.replace(/\s+/g, ' ').slice(0, 700) }].slice(
    -DOSSIER_LIMIT,
  )
}

export function dossierDigest(dossier: ResearchNote[] | undefined, _lang: Lang = 'en'): string {
  if (!dossier?.length) return ''
  const lines = dossier.map((note, index) => `${index + 1}. [${note.query}] ${note.answer}`)
  return `RESEARCH DESK (reference only — real-world facts, already looked up)
${lines.join('\n')}
- use it for physical detail: what a part is called, how a wound behaves, what a
  thing smells or weighs like. Never quote it as narration.
- if it contradicts the LEDGER or STATE, they win. A character may only act on a
  detail the scene actually gave them.`
}

/** The one place a note becomes visible to the player: the mind sheet. */
export function dossierLines(dossier: ResearchNote[] | undefined): string[] {
  if (!dossier?.length) return []
  return dossier.map((note) => `${note.query} — ${note.answer.slice(0, 180)}`)
}
