/**
 * Autonomous cast.
 *
 * A character is not a costume the narrator puts on for a scene; it is a small
 * machine with a want, a fear, a way of talking and a clock. The clock advances
 * every turn — including the turns the player spends elsewhere — and when it
 * completes, the world reports a development that the player did not cause.
 *
 * Everything here is deterministic, so a session replays identically.
 */

import { resolveLoc } from './loc.ts'
import { makeFact } from './memory.ts'
import type { Character, GameState, Lang } from './types.ts'

export interface AgendaTick {
  state: GameState
  /** Developments produced by clocks completing this turn. */
  developments: string[]
}

/** How fast a clock moves: presence slows it, danger speeds it up. */
function step(character: Character, state: GameState): number {
  const pressure = state.scene.threat >= 2 ? 1 : 0
  if (character.presence === 'gone') return 0
  return character.presence === 'present' ? 2 + pressure : 3 + pressure
}

export function tickAgendas(state: GameState): AgendaTick {
  if (!state.characters.length) return { state, developments: [] }
  const developments: string[] = []
  let next: GameState = state

  const characters = state.characters.map((character) => {
    if (character.presence === 'gone') return character
    const progress = character.agenda.progress + step(character, state)
    if (progress < 100) return { ...character, agenda: { ...character.agenda, progress } }

    // The clock completed: the character acted off-screen, on their own initiative.
    const line = character.agenda.onComplete
    developments.push(resolveLoc(line, state.lang))
    const links = [character.id, character.agenda.targetId].filter(
      (id): id is string => Boolean(id),
    )
    next = {
      ...next,
      facts: [
        ...next.facts,
        makeFact({
          id: `${character.id}-${character.agenda.id}-${state.turn}`,
          text: line,
          kind: 'fact',
          salience: 90,
          links,
          pinned: true,
        }),
      ],
    }
    return { ...character, agenda: { ...character.agenda, progress: 0 } }
  })

  next = { ...next, characters }
  return { state: next, developments }
}

/** Present characters first, then whoever is pulling hardest toward the player. */
export function visibleCast(state: GameState): Character[] {
  return [...state.characters]
    .filter((character) => character.presence !== 'gone')
    .sort((a, b) => {
      const presence = Number(b.presence === 'present') - Number(a.presence === 'present')
      if (presence !== 0) return presence
      return b.pull - a.pull
    })
}

/**
 * The cast block for the prompt. Drives and agendas are stated as facts the
 * narrator must not overrule — this is what keeps an NPC from becoming a
 * convenience for the player.
 */
export function castDigest(state: GameState, lang: Lang): string {
  const cast = visibleCast(state)
  if (!cast.length) return 'CAST\n(nobody is close enough to matter right now)'
  const lines = cast.map((character) => {
    const { drives, agenda } = character
    const want = resolveLoc(drives.want, lang)
    const fear = resolveLoc(drives.fear, lang)
    const speech = resolveLoc(character.speech, lang)
    const agendaLine = `${resolveLoc(agenda.title, lang)} (${agenda.progress}/100)`
    const complete = resolveLoc(agenda.onComplete, lang)
    return [
      `- ${character.id} | ${resolveLoc(character.name, lang)} | ${character.presence} | ${resolveLoc(character.role, lang)}`,
      `  wants: ${want}`,
      `  fears: ${fear}`,
      `  speaks: ${speech}`,
      `  own agenda: ${agendaLine} → ${complete}`,
      drives.secret ? `  hidden (never state outright): ${resolveLoc(drives.secret, lang)}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  })
  return `CAST (independent agents; they act from these drives even when nobody watches, and they never serve the player's convenience)
${lines.join('\n')}`
}
