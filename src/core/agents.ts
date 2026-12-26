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

import { fnv1a } from './hash.ts'
import { resolveLoc } from './loc.ts'
import { makeFact } from './memory.ts'
import type { Character, GameState, Lang, Loc } from './types.ts'

/** What followed the act, so two completions never read as one report. */
const AGENDA_ECHO: Loc[] = [
  { fa: 'کسی این را دید و اسم تو را هم زیر آن آورد.', en: 'Someone saw it happen and wrote your name under it.' },
  { fa: 'هیچ‌کس حرفی نزد، و همین بدتر است.', en: 'Nobody said anything, which is worse.' },
  { fa: 'صبح که شد، جای چیزی که جابه‌جا شد خالی بود.', en: 'By morning the place where it happened was empty.' },
  { fa: 'دو نفر دیگر هم فهمیدند — ولی نه از تو.', en: 'Two others found out too — not from you.' },
]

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
    // The same clock completes many times in a long session, so the report wears a
    // different after-image each time: a consequence has a witness, or a silence.
    const line = character.agenda.onComplete
    // Indexed by a hash of who/when, not by turn modulo the list: clocks that
    // complete on a fixed cadence would otherwise always land on the same echo.
    const echo = AGENDA_ECHO[fnv1a(`${character.id}:${state.turn}:${character.agenda.id}`) % AGENDA_ECHO.length]!
    const reported: Loc = {
      fa: `${resolveLoc(line, 'fa')} ${echo.fa}`,
      en: `${resolveLoc(line, 'en')} ${echo.en}`,
    }
    developments.push(resolveLoc(reported, state.lang))
    const line2 = reported
    const links = [character.id, character.agenda.targetId].filter(
      (id): id is string => Boolean(id),
    )
    next = {
      ...next,
      facts: [
        ...next.facts,
        makeFact({
          id: `${character.id}-${character.agenda.id}-${state.turn}`,
          text: line2,
          kind: 'fact',
          salience: 90,
          links,
          // High salience, but not pinned: a clock completes again and again, and
          // pinning every tick would fill the permanent space with routine news.
          // `memory.rankedFacts` keeps every pinned fact, so pinning is for the
          // few things the whole story stands on.
          pinned: false,
          turn: state.turn,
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
