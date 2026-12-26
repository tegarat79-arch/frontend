/**
 * Gear that behaves like gear.
 *
 * Three rules, and they are the whole module:
 *
 * 1. **No numbers reach the player.** `wear` is a hidden 0..100 truth used by
 *    the simulation. What the player sees is `seen`: the last state they
 *    actually put their hands on. A rifle is not "at 61%" — it is *unchecked*,
 *    and the day you strip it you find out what a week of damp ash did.
 * 2. **Knowledge is earned.** Carrying something tells you nothing about it.
 *    Inspection is a scene action, adjudicated like any other, and its finding
 *    is what the inventory then shows.
 * 3. **Every entry is real.** A G3 fires 7.62×51 from a 20-round magazine,
 *    weighs about 4.4 kg and kicks; its lubricant thickens in the cold and the
 *    bolt short-strokes. A Makarov is light, 8 rounds, and will not stop a
 *    determined man. None of that is decoration: it is what the prose may use
 *    when the player handles the thing.
 */

import { resolveLoc } from './loc.ts'
import type { GameState, Item, Lang, Loc } from './types.ts'

export type WearBand = 'sound' | 'worn' | 'failing' | 'broken'

export interface GearModel {
  id: string
  /** Real traits: the trade-offs the player can act on. */
  behaviour: Loc
  /** What neglect looks like on this specific object. */
  failure: Loc
  /** Damp and cold get into it. */
  coldSensitive?: boolean
  /** Wear added per hour of bad weather, unchecked. */
  exposurePerHour: number
  /** Wear added per use (a shot, a hard swing, a drop). */
  useWear: number
  /** The fault is inside: you cannot see it without working the action. */
  hidesFault: boolean
}

export const GEAR: Record<string, GearModel> = {
  g3: {
    id: 'g3',
    behaviour: {
      fa: 'ژ۳، ۷.۶۲×۵۱، خشاب بیست‌تایی، چهار کیلو و چهارصد. بردش بلند است و پس‌زمینه‌اش شانه‌ات را می‌برد؛ در عوض هر شلیک جای خودش را روی نقشهٔ شهر می‌گذارد. خشابش سنگین است و پرکردنش وقت می‌برد.',
      en: 'G3: 7.62×51, twenty-round magazine, 4.4 kg. Long reach, and the recoil takes your shoulder; in exchange, every shot draws itself on the map of the city. The magazine is heavy and slow to load.',
    },
    failure: {
      fa: 'روغن روی گلنگدن شیر گرفته. گلنگدن تا آخر عقب نمی‌رود، پس فشنگ تازه در نمی‌آید — یعنی یک شلیک داری، نه بیست تا.',
      en: 'The oil on the bolt has gone milky. The bolt does not travel its full length, so the next round never feeds — which means you have one shot, not twenty.',
    },
    coldSensitive: true,
    exposurePerHour: 9,
    useWear: 3,
    hidesFault: true,
  },
  makarov: {
    id: 'makarov',
    behaviour: {
      fa: 'ماکاروف، ۹×۱۸، هشت‌تایی، سبک و جمع‌وجور. در جیب گم می‌شود و در سرما هم معمولاً کار می‌کند؛ ولی بردش کوتاه است و یک مرد خیسِ کاپشن‌به‌تن را لزوماً نمی‌خواباند.',
      en: 'Makarov: 9×18, eight rounds, light and small. It disappears in a pocket and usually works in the cold; its reach is short, and it will not necessarily drop a wet man in a coat.',
    },
    failure: {
      fa: 'فنر خزانه‌اش سست شده. فشنگ اول می‌رود، دومی گیر می‌کند و باید خزانه را با کف دست بزنی.',
      en: 'The magazine spring has gone soft. The first round goes, the second jams, and you have to slap the base to seat it.',
    },
    coldSensitive: true,
    exposurePerHour: 6,
    useWear: 5,
    hidesFault: false,
  },
  rebar: {
    id: 'rebar',
    behaviour: {
      fa: 'میلگرد نیم‌متری، نوکش را روی سنگ تیز کرده‌اند. اهرم است پیش از آنکه سلاح باشد: در، قفل و آجر را باز می‌کند و تقریباً نمی‌شکند — نوکش خم می‌شود و با پتک صاف. عوضش هیچ فاصله‌ای نمی‌دهد؛ برای هر ضربه باید در دسترسِ دستِ طرف باشی.',
      en: 'Half a metre of rebar with its tip ground sharp. It is a lever before it is a weapon: it opens doors, locks and brick, and it practically does not break — the tip bends, and a hammer straightens it. What it does not give you is distance: every swing puts you within arm’s reach.',
    },
    failure: {
      fa: 'نوکش خم شده و رنگ زنگ زیر دستت می‌ماند؛ ولی این چیز نمی‌شکند. با پتک صافش می‌کنی و کارش را می‌کند.',
      en: 'The tip has curled and rust comes off on your palm — but this thing does not break. Hammer it straight and it goes back to work.',
    },
    // Steel rebar rusts; it does not wear out from being swung.
    exposurePerHour: 2,
    useWear: 0.4,
    hidesFault: false,
  },
  canteen: {
    id: 'canteen',
    behaviour: {
      fa: 'قوطی فلزی، درش لاستیک ندارد. تکانش می‌دهی و از صدا می‌فهمی چقدر مانده — این تنها چیزی است که از آب برایت گزارش می‌دهد.',
      en: 'A steel canteen with no rubber in the lid. Shake it and the sound tells you what is left — the only report you get on your water.',
    },
    failure: {
      fa: 'زنگ از درز بالا آمده. آبش مزهٔ آهن می‌دهد و هرچه کمتر شود، بویش بدتر می‌شود.',
      en: 'Rust has crept up the seam. The water tastes of iron, and the less there is, the worse it smells.',
    },
    exposurePerHour: 0,
    useWear: 0,
    hidesFault: false,
  },
  iodine: {
    id: 'iodine',
    behaviour: {
      fa: 'بتادین، نیم شیشه. روی زخم باز می‌سوزاند و بویش تا صبح با تو می‌ماند؛ برای زخم عمیق کافی نیست، فقط وقت می‌خرد.',
      en: 'Iodine, half a bottle. It burns in an open cut and the smell stays with you till morning; it is not enough for a deep wound, only time.',
    },
    failure: {
      fa: 'درش شل بسته شده و بخشی از آن تبخیر شده؛ رنگش پررنگ‌تر و اثرش کمتر است.',
      en: 'The cap has sat loose and part of it has evaporated: darker colour, less effect.',
    },
    exposurePerHour: 0.4,
    useWear: 2,
    hidesFault: false,
  },
  ration: {
    id: 'ration',
    behaviour: {
      fa: 'بیسکویت فشرده، خشک و بی‌مزه. سیرت نمی‌کند، فقط معده‌ات را قانع می‌کند که چیزی آمده.',
      en: 'Compressed biscuit, dry and tasteless. It does not fill you; it only persuades your stomach that something arrived.',
    },
    failure: {
      fa: 'نم کشیده و بوی کاغذ کهنه می‌دهد. خوردنش ممکن است، ولی بعدش باید آب پیدا کنی.',
      en: 'It has taken damp and smells of old paper. Edible, but it will send you looking for water.',
    },
    exposurePerHour: 1.2,
    useWear: 0,
    hidesFault: false,
  },
}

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
  const model = item.model ? GEAR[item.model] : undefined
  if (typeof item.wear !== 'number' && !item.seen) {
    return { headline: resolveLoc(item.note ?? SOUND, lang), known: !model }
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
  const behaviour = model ? resolveLoc(model.behaviour, lang) : ''
  const detail =
    band === 'sound'
      ? model
        ? behaviour
        : undefined
      : model
        ? resolveLoc(model.failure, lang)
        : undefined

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
  const model = item.model ? GEAR[item.model] : undefined
  const hidden = Boolean(model?.hidesFault) && band !== 'sound'

  const finding: Loc = hidden
    ? {
        fa: `${resolveLoc(model!.behaviour, 'fa').split('؛')[0]} — ولی وقتی می‌خواهی گلنگدن را بکشی، تا آخر نمی‌آید. ${resolveLoc(model!.failure, 'fa')}`,
        en: `${resolveLoc(model!.behaviour, 'en').split(';')[0]} — but the bolt will not come all the way back. ${resolveLoc(model!.failure, 'en')}`,
      }
    : band === 'sound'
      ? {
          fa: 'خشک و تمیز است؛ هرچه لازم دارد، همان است که هست.',
          en: 'Dry and clean. It is what it is.',
        }
      : { fa: resolveLoc(model?.failure ?? BAND_HEADLINE[band], 'fa'), en: resolveLoc(model?.failure ?? BAND_HEADLINE[band], 'en') }

  const previousBand = item.seen !== undefined ? wearBand(item.seen.wear) : undefined
  const sameBand = previousBand !== undefined && previousBand === band
  const seen = { wear, day: state.scene.day, time: state.scene.time }
  return {
    itemId: item.id,
    item: { ...item, seen },
    finding,
    band,
    wasHidden: hidden,
    ...(item.seen ? { lastSeen: item.seen, ...(previousBand ? { previousBand } : {}) } : {}),
    ...(sameBand ? { repeat: true } : {}),
  }
}

const COLD = /سرما|سرد|نمناک|برف|باران|یخ|cold|damp|snow|rain|ice/i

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
    const model = item.model ? GEAR[item.model] : undefined
    if (!model || model.exposurePerHour <= 0) return item
    const rate = model.coldSensitive ? model.exposurePerHour : model.exposurePerHour * 0.35
    const wear = Math.min(100, (typeof item.wear === 'number' ? item.wear : 0) + (rate * minutes) / 60)
    return { ...item, wear: Math.round(wear * 10) / 10 }
  })
}

/** Using something wears it out, whether or not anyone narrates that. */
export function useWear(items: Item[], input: string, kind: string): Item[] {
  const haystack = input.toLowerCase()
  return items.map((item) => {
    const model = item.model ? GEAR[item.model] : undefined
    if (!model || model.useWear <= 0) return item
    const named =
      `${item.name.fa} ${item.name.en}`.toLowerCase().includes(haystack) ||
      haystack.includes(item.name.fa.slice(0, 4))
    const fired =
      item.category === 'weapon' && /شلیک|تیر|fire|shoot|ضربه|می‌زنم|swing|hit/i.test(input)
    if (!named && !fired) return item
    const perUse = kind === 'do' ? model.useWear * 0.6 : model.useWear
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
    const model = item.model ? GEAR[item.model] : undefined
    const state_ = describeItem(item, lang)
    const known = item.seen
      ? `${lang === 'fa' ? 'checked at' : 'checked at'} ${item.seen.time}` +
        (model && wearBand(item.seen.wear) !== 'sound' ? ' — and it was not right' : '')
      : lang === 'fa'
        ? 'never checked in this session'
        : 'never checked in this session'
    const truth = model ? resolveLoc(model.behaviour, lang) : resolveLoc(item.note ?? SOUND, lang)
    return `- ${item.id} «${resolveLoc(item.name, lang)}» ×${item.qty} — ${truth}\n    what the player knows: ${known}; bag says: ${state_.headline}`
  })

  const hidden = ordered.length - shown.length
  return `GEAR — what these things really are, and what the player has verified
${rows.join('\n')}${hidden > 0 ? `\n- and ${hidden} more in the bag, unremarkable for now` : ''}
- rules: describe condition only through what the player has checked (the bag line above), never a number, a bar or a percentage. If something is unchecked, the honest answer is that they do not know — not a guess dressed as fact. When the engine hands you an INSPECTION block, that finding is the truth; narrate the handling (cold metal, the smell of old oil, the bolt stopping short), not a status readout. A fault that has not been discovered yet must not be narrated as known.`
}

/** The engine's answer, when the player finally looks. */
export function inspectionDirective(inspection: Inspection, lang: Lang): string {
  return `INSPECTION (the engine resolved the handling — this is now knowledge)
- item: ${inspection.itemId} «${resolveLoc(inspection.item.name, lang)}»
- you handled it and found: ${resolveLoc(inspection.finding, 'en')}
- the fault was ${inspection.wasHidden ? 'invisible until the action was worked — say what did not move, what the hand felt' : 'visible as soon as it was in the light'}
- rules: this is what the character now knows. Show the discovery in the hands (the bolt that stops, the spring that has gone soft, the rust that comes off on the palm) in one concrete image, then say what it costs them now — a rifle with one round in it is a different plan. The inventory has already been updated; do not contradict it.`
}
