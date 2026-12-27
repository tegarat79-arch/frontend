/**
 * Names, and the end of duplicates.
 *
 * There is **no pool of names here.** Nobody is generated: every person and place
 * in the story is invented by the narrator as the scene needs them, and this module
 * exists only to keep those inventions from colliding — two people may share a first
 * name only if their surnames differ, two places may never share a name, and
 * comparison is normalised so «سرکارگر کریم», «کریم» and «کریم  » are one man.
 */

import type { GameState, Loc } from './types.ts'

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

/** True when a name is written in Persian script and not a foreign import. */
export function isSettingConsistent(name: string): boolean {
  return /[\u0600-\u06FF]/.test(name)
}

/** The prompt rule, kept next to the code that enforces it. */
export const NAME_DISCIPLINE = `NAMES AND PLACES — you are the register
- There is no list of names in the build. Every person and place is invented by you,
  as the scene needs them, and Persian names that belong to one city.
- Do not import names from other cultures, and do not invent a second «کریم»: if a
  new person is needed, give them a first name and a family name that nobody in the
  ledger already carries.
- If you add someone with addCharacters, the engine rejects a duplicate name — so
  pick a different one rather than repeating a name to mean a different person.
- Places follow the same rule: one name, one place. Reuse the name you already
  used for a place instead of describing it again under a new label.`
