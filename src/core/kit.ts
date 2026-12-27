/**
 * Gear that behaves like gear.
 *
 * There is no catalogue here. The bag holds whatever the narrator invented, and no
 * object in this game has a spec sheet written in advance — so the module only owns
 * the mechanics that make a *thing* a thing:
 *
 * 1. **No numbers reach the player.** `wear` is a hidden 0..100 truth used by the
 *    simulation. What the player sees is `seen`: the last state they actually put
 *    their hands on. An object is not "at 61%" — it is *unchecked*.
 * 2. **Knowledge is earned.** Carrying something tells you nothing about it.
 *    Inspection is a scene action, adjudicated like any other, and its finding is
 *    what the inventory then shows.
 * 3. **Weather works quietly.** Anything with a tracked condition loses it faster in
 *    damp and cold, by category, and never announces the loss.
 */

import { resolveLoc } from './loc.ts'
import type { GameState, Item, Lang, Loc } from './types.ts'

export type WearBand = 'sound' | 'worn' | 'failing' | 'broken'

/** 0 (new) .. 100 (finished) → the band the prose is allowed to use. */
export function wearBand(wear: number): WearBand {
  if (wear >= 78) return 'broken'
  if (wear >= 52) return 'failing'
  if (wear >= 22) return 'worn'
  return 'sound'
}

const SOUND: Loc = {
  fa: 'کار می‌کند، همان‌طور که باید.',
  en: 'It works the way it should.',
}

const BAND_HEADLINE: Record<WearBand, Loc> = {
  sound: SOUND,
  worn: { fa: 'کار می‌کند، ولی آن‌طور که باید، نه.', en: 'It works — not the way it should.' },
  failing: {
    fa: 'به‌سختی کار می‌کند؛ دیگر رویش حساب نکن.',
    en: 'It works badly. Stop counting on it.',
  },
  broken: { fa: 'از کار افتاده.', en: 'It has stopped working.' },
}

export interface GearState {
  /** What the player is allowed to know, in prose. */
  headline: string
  detail?: string
  /** False when the player has never checked it: the bag says so out loud. */
  known: boolean
  band?: WearBand
}

/**
 * What the bag may say. It reads `seen`, never `wear`: an unchecked rifle is
 * described as unchecked, not as "failing", because the player has not earned
 * that knowledge yet.
 */
export function describeItem(item: Item, lang: Lang): GearState {
  if (typeof item.wear !== 'number' && !item.seen) {
    return { headline: resolveLoc(item.note ?? SOUND, lang), known: true }
  }
  if (!item.seen) {
    return {
      headline:
        lang === 'fa'
          ? 'از آخرین باری که دستش گرفتی خبری نداری؛ تا نگاهش نکنی، هرچه بگویی حدس است.'
          : 'You have not had your hands on it since; until you look, anything you say is a guess.',
      known: false,
    }
  }

  const band = wearBand(item.seen.wear)
  // The detail is the object's own note, if the narrator wrote one: the build has no
  // spec sheet to add. Otherwise the band's headline is the whole truth.
  const detail = item.note ? resolveLoc(item.note, lang) : undefined

  return {
    headline: resolveLoc(BAND_HEADLINE[band], lang),
    ...(detail ? { detail } : {}),
    known: true,
    band,
  }
}

export interface Inspection {
  itemId: string
  item: Item
  /** True when the player has checked this before and nothing has changed. */
  repeat?: boolean
  /** When the previous check happened, so the prose can say how long ago. */
  lastSeen?: { day: number; time: string }
  /** The band the player knew before this check, when they had checked before. */
  previousBand?: WearBand
  /** The sentence the narrator gets: what handling it actually told you. */
  finding: Loc
  band: WearBand
  /** True when the fault was invisible until the action was worked. */
  wasHidden: boolean
}

/** Does this input ask to look at a specific piece of gear? */
export function inspectionTarget(input: string, items: Item[], lang: Lang): Item | undefined {
  if (
    !/چک|بازرسی|نگاه|ورانداز|تمیز|روغن|باز کن|وضع|حالش|inspect|check|strip|clean|oil|look it over|field-strip/i.test(
      input,
    )
  ) {
    return undefined
  }
  const haystack = input.toLowerCase()
  const words = (name: Loc) =>
    `${name.fa} ${name.en}`
      .split(/[\s،.,:;()«»"'!؟?-]+/)
      .map((word) => word.trim().toLowerCase())
      .filter((word) => (/[\u0600-\u06FF]/.test(word) ? word.length >= 3 : word.length >= 4))
  const hit = items.find((item) => words(item.name).some((word) => haystack.includes(word)))
  if (hit) return hit
  // «سلاح را چک می‌کنم» is a real thing to say; resolve it to the primaries.
  if (lang === 'fa' && /سلاح|تفنگ|کلت|اسلحه/.test(input)) {
    return items.find((item) => item.category === 'weapon')
  }
  if (/weapon|gun|rifle|pistol/.test(haystack)) {
    return items.find((item) => item.category === 'weapon')
  }
  return undefined
}

/**
 * Handling gear is how knowledge arrives. The engine decides what was found —
 * the model only narrates it — so the bag can never disagree with the prose.
 */
export function inspectItem(item: Item, state: GameState): Inspection {
  const wear = typeof item.wear === 'number' ? item.wear : 0
  const band = wearBand(wear)
  const finding: Loc =
    band === 'sound'
      ? {
          fa: 'خشک و تمیز است؛ هرچه لازم دارد، همان است که هست.',
          en: 'Dry and clean. It is what it is.',
        }
      : { fa: resolveLoc(BAND_HEADLINE[band], 'fa'), en: resolveLoc(BAND_HEADLINE[band], 'en') }

  const previousBand = item.seen !== undefined ? wearBand(item.seen.wear) : undefined
  const sameBand = previousBand !== undefined && previousBand === band
  const seen = { wear, day: state.scene.day, time: state.scene.time }
  return {
    itemId: item.id,
    item: { ...item, seen },
    finding,
    band,
    wasHidden: false,
    ...(item.seen ? { lastSeen: item.seen, ...(previousBand ? { previousBand } : {}) } : {}),
    ...(sameBand ? { repeat: true } : {}),
  }
}

const COLD = /سرما|سرد|نمناک|برف|باران|یخ|cold|damp|snow|rain|ice/i

/** Wear per use, for anything whose condition is tracked. */
const USE_WEAR = 3

/** How fast a tracked condition goes, per hour of damp and cold, by category. */
const WEATHER_RATE: Record<string, number> = { weapon: 6, tool: 5, food: 3, medical: 2, misc: 3 }

/**
 * Weather does its work quietly. Nothing is announced: the player learns it the
 * day they finally take the thing apart.
 */
export function weatherWear(state: GameState, minutes: number): Item[] {
  const weatherText = `${resolveLoc(state.scene.weather ?? { fa: '', en: '' }, 'fa')} ${resolveLoc(
    state.scene.weather ?? { fa: '', en: '' },
    'en',
  )}`
  const harsh = COLD.test(weatherText)
  if (!harsh || minutes <= 0) return state.inventory
  return state.inventory.map((item) => {
    // Only things whose condition is tracked can lose it — a thing with no `wear` is
    // not being simulated, so the weather does not secretly start one.
    if (typeof item.wear !== 'number') return item
    const rate = WEATHER_RATE[item.category] ?? 3
    const wear = Math.min(100, item.wear + (rate * minutes) / 60)
    return { ...item, wear: Math.round(wear * 10) / 10 }
  })
}

/** Using something wears it out, whether or not anyone narrates that. */
export function useWear(items: Item[], input: string, kind: string): Item[] {
  const haystack = input.toLowerCase()
  return items.map((item) => {
    // Only tracked things wear: a use is a use whether or not the build agrees.
    if (typeof item.wear !== 'number') return item
    const named =
      `${item.name.fa} ${item.name.en}`.toLowerCase().includes(haystack) ||
      haystack.includes(item.name.fa.slice(0, 4))
    const fired =
      item.category === 'weapon' && /شلیک|تیر|fire|shoot|ضربه|می‌زنم|swing|hit/i.test(input)
    if (!named && !fired) return item
    const perUse = (kind === 'do' ? USE_WEAR * 0.6 : USE_WEAR)
    const wear = Math.min(100, (typeof item.wear === 'number' ? item.wear : 0) + perUse)
    return { ...item, wear: Math.round(wear * 10) / 10 }
  })
}

/* ------------------------------------------------------------------ *
 * Prompt sections
 * ------------------------------------------------------------------ */

/** What the gear really is, and what the player has actually verified. */
/**
 * Which gear the prompt talks about.
 *
 * A long session fills the bag, and enumerating all of it every turn is how a
 * prompt quietly becomes unaffordable. The block is therefore ranked and capped:
 * the things that are worn, the things that have been handled, the weapons and
 * tools — and a count of the rest, so the narrator knows the bag is bigger than
 * the list without being told about every spoon.
 */
function gearOrder(item: Item): number {
  const band = item.wear === undefined ? 1 : wearBand(item.wear)
  const bandScore = band === 'broken' ? 4 : band === 'failing' ? 3 : band === 'worn' ? 2 : 0
  const category = item.category === 'weapon' ? 3 : item.category === 'tool' ? 2 : 1
  const handled = item.seen ? 2 : 0
  return bandScore * 10 + category * 2 + handled
}

export function gearDigest(state: GameState, lang: Lang): string {
  const ordered = [...state.inventory].sort((a, b) => gearOrder(b) - gearOrder(a))
  const shown = ordered.slice(0, 6)
  const rows = shown.map((item) => {
    const state_ = describeItem(item, lang)
    const known = item.seen
      ? `${lang === 'fa' ? 'checked at' : 'checked at'} ${item.seen.time}` +
        (wearBand(item.seen.wear) !== 'sound' ? ' — and it was not right' : '')
      : lang === 'fa'
        ? 'never checked in this session'
        : 'never checked in this session'
    const truth = resolveLoc(item.note ?? SOUND, lang)
    return `- ${item.id} «${resolveLoc(item.name, lang)}» ×${item.qty} — ${truth}\n    what the player knows: ${known}; bag says: ${state_.headline}`
  })

  const hidden = ordered.length - shown.length
  return `BAG — what these things are, and what the player has verified
${rows.join('\n')}${hidden > 0 ? `\n- and ${hidden} more in the bag, unremarkable for now` : ''}
- rules: describe condition only through what the player has checked (the bag line above), never a number, a bar or a percentage. If something is unchecked, the honest answer is that they do not know — not a guess dressed as fact. When the engine hands you an INSPECTION block, that finding is the truth; narrate the handling (cold metal, the smell of old oil, the bolt stopping short), not a status readout. A fault that has not been discovered yet must not be narrated as known.`
}

/** The engine's answer, when the player finally looks. */
export function inspectionDirective(inspection: Inspection, lang: Lang): string {
  return `INSPECTION (the engine resolved the handling — this is now knowledge)
- item: ${inspection.itemId} «${resolveLoc(inspection.item.name, lang)}»
- you handled it and found: ${resolveLoc(inspection.finding, 'en')}
- the fault was ${inspection.wasHidden ? 'invisible until the action was worked — say what did not move, what the hand felt' : 'visible as soon as it was in the light'}
- rules: this is what the character now knows. Show the discovery in the hands (the bolt that stops, the spring that has gone soft, the rust that comes off on the palm) in one concrete image, then say what it costs them now — a tool that half works is a different plan. The inventory has already been updated; do not contradict it.`
}
