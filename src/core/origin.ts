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
  /** Later additions; older callers (and tests) may omit them. */
  start?: string
  want?: string
  fear?: string
  keepsake?: string
}

/** The fields a player may leave blank — the narrator fills those from the rest. */
export const OPTIONAL_FIELDS: Array<keyof OriginInput> = [
  'temperament',
  'looks',
  'past',
  'context',
  'want',
  'fear',
  'keepsake',
]

/** The same text in both languages — the player types one language, we keep it. */
function both(text: string): Loc {
  const clean = text.trim()
  return { fa: clean, en: clean }
}

export function emptyOriginInput(): OriginInput {
  return {
    name: '',
    temperament: '',
    looks: '',
    past: '',
    context: '',
    start: '',
    want: '',
    fear: '',
    keepsake: '',
  }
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
    start: both(input.start ?? ''),
    want: both(input.want ?? ''),
    fear: both(input.fear ?? ''),
    keepsake: both(input.keepsake ?? ''),
    recordedAt: now,
  }
}

/**
 * Answers the player left blank. The narrator is allowed to invent these once,
 * from the résumé that *is* filled in — and from then on they are as binding as
 * anything typed. This is what keeps the form short without making the character
 * thin.
 */
export function unfilledFields(input: OriginInput): Array<keyof OriginInput> {
  return OPTIONAL_FIELDS.filter((key) => (input[key] ?? '').trim().length === 0)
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

  /**
   * The opening paragraph is the room, not a form letter.
   *
   * This used to *replace* the scene's first line with "You are <name>. <looks>",
   * which is why every run opened on the same flat address no matter where the
   * seed had put the player. Now the composed opening stands; if the player filled
   * in their own starting point, that sentence becomes the first line and the
   * opening's own hook is kept after it, because their answer is the more specific
   * truth. Their name and body live in the ORIGIN section the narrator reads.
   */
  const chosen = resolveLoc(origin.start ?? { fa: '', en: '' }, state.lang).trim()
  const firstNarrator = state.log.findIndex((entry) => entry.role === 'narrator')
  const log =
    firstNarrator >= 0 && chosen
      ? state.log.map((entry, index) => {
          if (index !== firstNarrator) return entry
          const paragraphs = resolveLoc(entry.text, state.lang).split('\n\n')
          const hook = paragraphs.length > 1 ? paragraphs[paragraphs.length - 1]! : paragraphs[0]!
          const text: Loc =
            state.lang === 'fa' ? { fa: `${chosen}\n\n${hook}`, en: entry.text.en } : { fa: entry.text.fa, en: `${chosen}\n\n${hook}` }
          return { ...entry, text }
        })
      : state.log

  // What the player wrote is the only thing the world starts with: the keepsake
  // becomes the first thing in the bag, in their own words, because they are the one
  // who said they carry it. Their starting point is *not* pasted into the scene's
  // place label — an answer is a sentence, not a place name; the narrator reads it
  // (originDigest) and names the ground itself in the first delta.
  const carried = resolveLoc(origin.keepsake ?? { fa: '', en: '' }, state.lang).trim()
  const inventory =
    carried && !state.inventory.some((item) => item.id === 'keepsake')
      ? [
          ...state.inventory,
          {
            id: 'keepsake',
            name: origin.keepsake!,
            qty: 1,
            category: 'misc' as const,
          },
        ]
      : state.inventory

  return { ...state, player, origin, log, inventory }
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
  add('what they are after', origin.want ?? { fa: '', en: '' })
  add('what they avoid', origin.fear ?? { fa: '', en: '' })
  add('what they carry', origin.keepsake ?? { fa: '', en: '' })

  const blank = (['temperament', 'looks', 'past', 'context', 'want', 'fear', 'keepsake'] as const).filter(
    (key) => !resolveLoc(origin[key] ?? { fa: '', en: '' }, lang),
  )
  const gaps = blank.length
    ? `\nUNANSWERED (the player left these to you): ${blank.join(', ')}.
- fill them here, now, out of the answers above — one concrete detail each, not a
  paragraph. A body detail from a trade, a fear from a loss, a keepsake from a past.
- once stated they are part of WHO THE PLAYER IS and cannot be re-invented later.`
    : ''

  const start = resolveLoc(origin.start ?? { fa: '', en: '' }, lang)

  return `WHO THE PLAYER IS (their own words; keep it true)
${lines.join('\n')}${gaps}${
    start
      ? `\nWHERE THEY BEGIN (the player chose this; the first scene happens here, and if it\nnames a place, record it with remember_place and keep it):\n- ${start}`
      : ''
  }
- this never overrides STATE: a body that is wounded is wounded, and a past that
  claims a skill does not conjure the tool for it.`
}
