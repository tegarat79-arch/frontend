/**
 * The right to invent.
 *
 * The system prompt forbids the narrator from granting knowledge the character
 * never had. It does **not** forbid the world from existing before it is named.
 * This module supplies the other half of that law: a per-turn budget of new
 * canonical detail, plus a reading of the input for *unknown references* — things
 * the player has just pointed at that the state has never defined.
 *
 * Discovery is the point of the game. When the player turns to a stranger, an
 * unopened door or a sound in the dark, the narrator must build it — concretely,
 * consistently, and on the record.
 */

import { resolveLoc } from './loc.ts'
import type { GameState, Loc } from './types.ts'

export interface ImprovBrief {
  /** How many new canonical entities may be created this turn. */
  slots: number
  /** References the player made that the world has not defined yet. */
  unknown: string[]
  /** What the new detail should be attached to, when there is an anchor. */
  anchor?: string
  /** The instruction to put in the prompt. */
  directive: Loc
}

/** Words that are grammar, not entities. */
const STOP = new Set([
  'آن', 'این', 'اون', 'یک', 'همان', 'همین', 'آنها', 'اینجا', 'آنجا', 'چیزی', 'کسی',
  'the', 'that', 'this', 'those', 'there', 'here', 'something', 'someone', 'it',
])

/**
 * Places and abstractions are not strangers. «آن محله» is a direction, not a
 * person waiting to be invented — building a boy with a torch for it was the
 * kind of contradiction that makes the world feel arbitrary.
 */
export const PLACE_NOUNS = new Set([
  'محله', 'کوچه', 'خیابان', 'شهر', 'ترمینال', 'مخزن', 'بازار', 'اتوبان', 'جاده',
  'ساختمان', 'ساختمون', 'اتاق', 'انبار', 'پشت‌بام', 'پشت بام', 'دیوار', 'پنجره',
  'آسمان', 'زمین', 'مسیر', 'سمت', 'طرف', 'جهت', 'ناحیه', 'منطقه', 'بلوک', 'ایستگاه',
  'street', 'alley', 'block', 'district', 'city', 'road', 'sky', 'direction', 'side',
])

/**
 * Known words, not a known string: «در» must be found as a word, not as a
 * substring of «دریافت». Everything already named anywhere in the state counts as
 * defined — that is what stops the narrator re-inventing Mira's name.
 */
function knownWords(state: GameState): Set<string> {
  const parts: string[] = []
  for (const character of state.characters) parts.push(character.name.fa, character.name.en)
  for (const mission of state.missions) parts.push(mission.title.fa, mission.title.en)
  for (const fact of state.facts) parts.push(fact.text.fa, fact.text.en)
  for (const item of state.inventory) parts.push(item.name.fa, item.name.en)
  parts.push(state.scene.place.fa, state.scene.place.en)
  if (state.scene.weather) parts.push(state.scene.weather.fa, state.scene.weather.en)

  const words = new Set<string>()
  for (const part of parts) {
    for (const word of part.split(/[\s،.,:;()«»"'!؟?-]+/)) {
      const clean = word.trim().toLowerCase()
      if (clean.length >= 2) words.add(clean)
    }
  }
  return words
}

/**
 * Persian: «آن مرد», «این در» — a demonstrative plus a noun is a pointing gesture.
 * English: "the stranger", "that door". Both are cheap heuristics, and both only
 * *suggest*; the narrator keeps the final call.
 */
export function unknownReferences(state: GameState, input: string): string[] {
  const known = knownWords(state)
  const found: string[] = []

  for (const match of input.matchAll(/(?:آن|این|اون|همان)\s+([\u0600-\u06FF]{2,})/g)) {
    const noun = match[1]!
    if (STOP.has(noun) || PLACE_NOUNS.has(noun)) continue
    if (known.has(noun)) continue
    found.push(noun)
  }
  for (const match of input.matchAll(/\b(?:the|that|this)\s+([a-zA-Z]{4,})\b/gi)) {
    const noun = match[1]!
    if (STOP.has(noun.toLowerCase()) || PLACE_NOUNS.has(noun.toLowerCase())) continue
    if (known.has(noun.toLowerCase())) continue
    found.push(noun)
  }

  return [...new Set(found)].slice(0, 3)
}

export function improvBrief(state: GameState, input: string): ImprovBrief {
  const unknown = unknownReferences(state, input)
  const anchor =
    state.characters.find((character) => character.presence === 'present')?.id ??
    state.missions.find((mission) => mission.status === 'open' || mission.status === 'active')?.id

  // A pointed-at unknown earns a bigger budget than an ordinary turn: the player
  // asked a question, and an answer needs furniture.
  const slots = unknown.length ? 2 : 1

  const fa = unknown.length
    ? `بازیکن به چیزی اشاره کرد که هنوز وجود ندارد: «${unknown.join('»، «')}». همین حالا و مشخص بسازش — جنس، اندازه، بو، و اینکه چه کسی قبلاً به آن دست زده — و بلافاصله در delta ثبتش کن تا کانون بشود.`
    : `اگر این نوبت به چیزی برخوردی که هنوز در جهان تعریف نشده، بسازش (${slots} جزئیات تازه) و همانجا در delta ثبتش کن؛ چیزی که ثبت نشود، وجود ندارد.`

  const en = unknown.length
    ? `The player pointed at something that does not exist yet: "${unknown.join('", "')}". Build it now and concretely — material, size, smell, who touched it before — and record it in the delta in the same turn so it becomes canon.`
    : `If this turn meets something the world has not defined, build it (${slots} new detail${slots === 1 ? '' : 's'}) and record it in the delta in the same turn. What is not recorded does not exist.`

  return {
    slots,
    unknown,
    ...(anchor ? { anchor } : {}),
    directive: { fa, en },
  }
}

/** The prompt section. Kept short: it is a permission slip, not an essay. */
export function improvSection(state: GameState, input: string): string {
  const brief = improvBrief(state, input)
  return `IMPROV (the right to invent — the other half of the information law)
- new canonical details allowed this turn: ${brief.slots}
- unknown references in the player's input: ${brief.unknown.length ? brief.unknown.join(', ') : 'none'}
- ${resolveLoc(brief.directive, 'en')}
- record every invention through \`facts\` (kind: clue), \`characters\`, \`addMissions\` or \`edges\`; an invented detail that never reaches the delta will be contradicted by the ledger later, and that is on you.
- invention is for the *world*: places, strangers, objects, traces, sounds. It is never a shortcut to knowledge the character has not earned, and it never rewrites a recorded fact.`
}
