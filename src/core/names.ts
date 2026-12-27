/**
 * Names, and the end of duplicates.
 *
 * A city only feels real if its names belong to it: Persian first names, family
 * names that sound like they came from the same street, place names that read
 * like a district rather than a fantasy map. And nobody should ever meet two
 * different «کریم»s because the narrator was improvising.
 *
 * This module owns three small promises:
 *
 * 1. **Culture.** Generated names come from pools written for this scenario.
 * 2. **Uniqueness.** Two people may share a first name only if their surnames
 *    differ; two places may never share a name. Comparison is normalised, so
 *    «سرکارگر کریم», «کریم» and «کریم  » are the same man.
 * 3. **Stability.** The same seed produces the same suggestion, so a replay of a
 *    session does not shuffle the city.
 */

import type { GameState, Loc } from './types.ts'

/** First names that belong to this city, not to a fantasy novel. */
export const NAME_POOL = {
  feminine: [
    'میرا', 'سارا', 'نگار', 'لیلا', 'شیرین', 'فرشته', 'زهرا', 'مریم', 'آزاده',
    'نرگس', 'سمیرا', 'هاله', 'پروین', 'گلناز', 'رؤیا', 'مهتاب', 'ثریا', 'بهاره',
  ],
  masculine: [
    'کریم', 'حسن', 'رضا', 'مهدی', 'ناصر', 'بهرام', 'سعید', 'یوسف', 'اکبر',
    'منصور', 'جواد', 'فریدون', 'کاوه', 'رستم', 'اسد', 'بابک', 'شهاب', 'امیر',
  ],
  surnames: [
    'کریمی', 'حلبی', 'نجاتی', 'سپهری', 'رستگار', 'بیات', 'کاشانی', 'شریفی',
    'مرادی', 'طاهری', 'زندی', 'آذری', 'پناهی', 'سلطانی', 'نوری', 'بهرامی',
  ],
  /** Districts, streets, water, ruins — a city that has been through something. */
  places: [
    'محلهٔ جوادیه', 'خیابان سرو', 'بازار سوخته', 'مخزن شهدا', 'پل راه‌آهن',
    'کوچهٔ هفتم', 'ایستگاه متروک', 'کارخانهٔ قند', 'بیمارستان سوخته',
    'پشت‌بام مسجد', 'چاه هفتم', 'دوراهی سیلو', 'انبار غربی', 'پادگان خالی',
  ],
}

const TITLES = /^(سرکارگر|سروان|سرگرد|دکتر|مهندس|خانم|آقای|حاج|شیخ|سید|mr\.?|mrs\.?|dr\.?|captain|sergeant|foreman)\s+/i

/** Strip titles, ZWNJ, punctuation and case so «سرکارگر کریم» ≡ «کریم». */
export function normaliseName(text: string): string {
  return text
    .replace(/\u200c/g, ' ')
    .replace(TITLES, '')
    .replace(/[.,،؛;:()«»"'!؟?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Every name the state already spends, in one set. */
export function usedNames(state: GameState): Set<string> {
  const names = new Set<string>()
  for (const character of state.characters) {
    names.add(normaliseName(character.name.fa))
    names.add(normaliseName(character.name.en))
    if (character.surname) {
      names.add(normaliseName(character.surname.fa))
      names.add(normaliseName(character.surname.en))
    }
  }
  for (const place of state.world.places) {
    names.add(normaliseName(place.name.fa))
    names.add(normaliseName(place.name.en))
  }
  return names
}

/** Is this name already taken? Returns the colliding name, if any. */
export function collision(state: GameState, candidate: string): string | undefined {
  const key = normaliseName(candidate)
  if (!key) return undefined
  for (const used of usedNames(state)) {
    if (!used) continue
    if (used === key) return used
  }
  return undefined
}

/** Two people may share a first name only if nothing else makes them the same. */
export function samePerson(
  a: { name: Loc; surname?: Loc },
  b: { name: Loc; surname?: Loc },
): boolean {
  const firstSame = normaliseName(a.name.fa) === normaliseName(b.name.fa)
  const surnameSame =
    Boolean(a.surname && b.surname) &&
    normaliseName(a.surname!.fa) === normaliseName(b.surname!.fa)
  return firstSame && (surnameSame || (!a.surname && !b.surname))
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[Math.abs(seed) % list.length]!
}

export interface SuggestedName {
  name: Loc
  surname: Loc
}

/**
 * A name that is not already in the story, drawn deterministically. If the pools
 * are exhausted (they will not be), it falls back to a numeral rather than to a
 * duplicate.
 */
export function suggestName(
  state: GameState,
  seed: number,
  gender: 'feminine' | 'masculine' | 'any' = 'any',
): SuggestedName {
  const firsts =
    gender === 'feminine'
      ? NAME_POOL.feminine
      : gender === 'masculine'
        ? NAME_POOL.masculine
        : [...NAME_POOL.feminine, ...NAME_POOL.masculine]

  for (let attempt = 0; attempt < firsts.length * 4; attempt += 1) {
    const first = pick(firsts, seed + attempt * 7)
    const surname = pick(NAME_POOL.surnames, seed + attempt * 13 + 5)
    const full = `${first} ${surname}`
    if (!collision(state, first) && !collision(state, full)) {
      return { name: { fa: first, en: first }, surname: { fa: surname, en: surname } }
    }
  }

  // Deterministic last resort: a numeral, never a copy of someone living.
  const index = Math.abs(seed) % 97
  return {
    name: { fa: `ناشناس ${index}`, en: `Unnamed ${index}` },
    surname: { fa: '', en: '' },
  }
}

/** A place the story does not already use. */
export function suggestPlace(state: GameState, seed: number): Loc {
  for (let attempt = 0; attempt < NAME_POOL.places.length * 3; attempt += 1) {
    const candidate = pick(NAME_POOL.places, seed + attempt * 11)
    if (!collision(state, candidate)) return { fa: candidate, en: candidate }
  }
  const index = Math.abs(seed) % 89
  return { fa: `کوچهٔ بی‌نام ${index}`, en: `Nameless lane ${index}` }
}

/** True when a name is written in Persian script and not a foreign import. */
export function isSettingConsistent(name: string): boolean {
  return /[\u0600-\u06FF]/.test(name)
}

/** The prompt rule, kept next to the code that enforces it. */
export const NAME_DISCIPLINE = `NAMES AND PLACES — the city has a register
- Every person and place in this story is Persian and belongs to this city. Do not
  import names from other cultures, and do not invent a second «کریم»: if a new
  person is needed, give them a first name and a family name that nobody in the
  ledger already carries.
- If you add someone with addCharacters, the engine rejects a duplicate name — so
  pick a different one rather than repeating a name to mean a different person.
- Places follow the same rule: one name, one place. Reuse the name you already
  used for a place instead of describing it again under a new label.`
