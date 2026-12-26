/**
 * The origin form.
 *
 * A session starts by asking who the player is: a name, a temperament, a body, a
 * past, and the situation they walked into. Those five answers are stored on the
 * state (`origin`) and become a prompt section, so the narrator's first line is
 * about *this* person rather than a stranger.
 *
 * It is asked exactly once. After that the origin is part of the world: it can be
 * amended by play (a new scar, a name the city learns), never re-typed. That is
 * why it lives in the save rather than in a component's memory.
 */

import { resolveLoc } from './loc.ts'
import { mergeSkills, skillsFromOrigin } from './skills.ts'
import type { GameState, Lang, Loc, Origin } from './types.ts'

export type { Origin }

export interface OriginInput {
  name: string
  temperament: string
  looks: string
  past: string
  context: string
}

/** The same text in both languages — the player types one language, we keep it. */
function both(text: string): Loc {
  const clean = text.trim()
  return { fa: clean, en: clean }
}

export function emptyOriginInput(): OriginInput {
  return { name: '', temperament: '', looks: '', past: '', context: '' }
}

/** Only the name is load-bearing; the rest may be left to the narrator. */
export function isValidOrigin(input: OriginInput): boolean {
  return input.name.trim().length >= 2
}

export function makeOrigin(input: OriginInput, now = Date.now()): Origin {
  return {
    name: input.name.trim().slice(0, 40),
    temperament: both(input.temperament),
    looks: both(input.looks),
    past: both(input.past),
    context: both(input.context),
    recordedAt: now,
  }
}

/** Write the origin into the world the player is about to enter. */
export function applyOrigin(state: GameState, origin: Origin): GameState {
  // The five answers are also a CV: whatever trade the player described becomes
  // a level, and it starts from what the seed gave everyone.
  const described = `${origin.past.fa} ${origin.context.fa} ${origin.temperament.fa}`
  const player = {
    ...state.player,
    name: origin.name ? { fa: origin.name, en: origin.name } : state.player.name,
    skills: mergeSkills(state.player.skills, skillsFromOrigin(described, state.lang)),
  }

  // The opening address: the narrator's first line now belongs to this character.
  const address: Loc = origin.context.fa
    ? {
        fa: `تو ${origin.name} هستی. ${origin.temperament.fa} ${origin.looks.fa}`.trim(),
        en: `You are ${origin.name}. ${origin.temperament.en} ${origin.looks.en}`.trim(),
      }
    : {
        fa: `تو ${origin.name} هستی.`,
        en: `You are ${origin.name}.`,
      }

  const firstNarrator = state.log.findIndex((entry) => entry.role === 'narrator')
  const log =
    firstNarrator >= 0
      ? state.log.map((entry, index) =>
          index === firstNarrator ? { ...entry, text: address } : entry,
        )
      : state.log

  return { ...state, player, origin, log }
}

export function hasOrigin(state: GameState): boolean {
  return Boolean(state.origin?.name)
}

/** The prompt view of the player's own character. */
export function originDigest(state: GameState, lang: Lang = 'en'): string {
  const origin = state.origin
  if (!origin) return ''

  const lines = [`- name: ${origin.name}`]
  const add = (label: string, value: Loc) => {
    const text = resolveLoc(value, lang)
    if (text) lines.push(`- ${label}: ${text}`)
  }
  add('temperament', origin.temperament)
  add('body', origin.looks)
  add('past', origin.past)
  add('why here, now', origin.context)

  return `WHO THE PLAYER IS (their own words; keep it true)
${lines.join('\n')}
- this never overrides STATE: a body that is wounded is wounded, and a past that
  claims a skill does not conjure the tool for it.`
}
