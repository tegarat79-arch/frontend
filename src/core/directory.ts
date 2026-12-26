/**
 * The two lists behind the status sheet.
 *
 * **People** is everyone the story has touched — not only the cast with an
 * agenda, but the stranger built out of a sentence, the name dropped in a fact,
 * the man who is dead. Each row carries a stable number, a relationship score out
 * of ten, and one colour that answers the only question that matters at a glance:
 * can I do anything about this person right now?
 *
 *   black — dead. Nothing to do, nothing to say.
 *   red   — an enemy: they are a problem, not a possibility.
 *   green — reachable: here or near enough that a turn can touch them.
 *   blue  — an ally the player is not standing next to.
 *   grey  — a ghost: named, present in the story, location unknown.
 *
 * **Places** is every place the player has stood in or heard named, the current
 * one marked green. Both lists are derived from the save, never stored twice, so
 * they cannot disagree with the world.
 */

import { fnv1a } from './hash.ts'
import { normaliseName } from './names.ts'
import { resolveLoc } from './loc.ts'
import type { Character, GameState, Lang, Loc, PlaceEntry, Relation } from './types.ts'

export type PersonColour = 'black' | 'red' | 'green' | 'blue' | 'grey'

export interface PersonView {
  /** Stable 3-digit id, shown as #۱۲۳. */
  number: number
  key: string
  name: Loc
  /** Short, dynamic line under the name. */
  description: Loc
  colour: PersonColour
  /** 0..10 — the relationship score, 10 being the best it gets. */
  score: number
  /** True when a turn can reach them from where the player stands. */
  reachable: boolean
  dead: boolean
}

export interface PlaceView {
  key: string
  name: Loc
  note: Loc
  current: boolean
}

const score = (stance: number): number =>
  Math.max(0, Math.min(10, Math.round((stance + 100) / 20)))

function relationFor(state: GameState, id: string): Relation | undefined {
  return state.relations.find((relation) => relation.id === id)
}

/** A person's own words about who they are, trimmed to a line. */
function shortLine(text: Loc, lang: Lang): string {
  const raw = resolveLoc(text, lang).trim()
  const first = raw.split(/[.;؛]/)[0] ?? raw
  return first.length > 96 ? `${first.slice(0, 93)}…` : first
}

function nameOf(person: Character): Loc {
  const first = person.name
  const surname = person.surname
  if (!surname) return first
  return {
    fa: `${first.fa} ${surname.fa}`.trim(),
    en: `${first.en} ${surname.en}`.trim(),
  }
}

function colourOf(person: Character, scoreValue: number): { colour: PersonColour; reachable: boolean } {
  const dead = person.alive === false
  const reachable =
    !dead && (person.presence === 'present' || person.proximity === 'here' || person.proximity === 'near')
  if (dead) return { colour: 'black', reachable: false }
  if (scoreValue <= 3) return { colour: 'red', reachable }
  if (reachable) return { colour: 'green', reachable }
  if (scoreValue >= 7) return { colour: 'blue', reachable }
  return { colour: 'grey', reachable }
}

/**
 * Everyone the player has met, heard named, or had built into the world. The
 * order is stable: the cast first, then anyone else, so ids do not reshuffle
 * between turns.
 */
export function directoryPeople(state: GameState, lang: Lang): PersonView[] {
  const seen = new Set<string>()
  const rows: PersonView[] = []

  const push = (key: string, name: Loc, description: Loc, person?: Character) => {
    if (seen.has(key)) return
    seen.add(key)
    const stance = relationFor(state, key)?.stance ?? 0
    const value = person ? colourOf(person, score(stance)) : { colour: 'grey' as PersonColour, reachable: false }
    rows.push({
      number: (fnv1a(key) % 900) + 100,
      key,
      name,
      description,
      colour: value.colour,
      score: score(stance),
      reachable: value.reachable,
      dead: person?.alive === false,
    })
  }

  for (const person of state.characters) {
    const known = person.nameKnown !== false
    const role = resolveLoc(person.role, lang)
    const where =
      person.alive === false
        ? lang === 'fa'
          ? 'مرده.'
          : 'Dead.'
        : person.presence === 'present'
          ? lang === 'fa'
            ? 'همین‌جا با توست.'
            : 'Here with you.'
          : person.proximity === 'near'
            ? lang === 'fa'
              ? 'نزدیک است؛ یک نوبت فاصله.'
              : 'Near — one turn away.'
            : person.proximity === 'far'
              ? lang === 'fa'
                ? 'دور است.'
                : 'Far.'
              : lang === 'fa'
                ? 'جایش معلوم نیست.'
                : 'Whereabouts unknown.'
    push(
      person.id,
      known ? nameOf(person) : { fa: 'ناشناس', en: 'Unnamed' },
      { fa: `${role}. ${where}`, en: `${role}. ${where}` },
      person,
    )
  }

  // People who exist in the ledger but not in the cast: a relation the story
  // named in passing.
  for (const relation of state.relations) {
    if (relation.kind !== 'person') continue
    push(relation.id, relation.name, {
      fa: shortLine(relation.note ?? relation.name, 'fa'),
      en: shortLine(relation.note ?? relation.name, 'en'),
    })
  }

  return rows.sort((a, b) => {
    const rank = (row: PersonView) =>
      row.dead ? 3 : row.colour === 'green' ? 0 : row.colour === 'red' ? 1 : row.colour === 'blue' ? 2 : 2
    const diff = rank(a) - rank(b)
    return diff !== 0 ? diff : b.score - a.score
  })
}

/** Where the player has been, and what they know about it. */
export function directoryPlaces(state: GameState): PlaceView[] {
  const current = resolveLoc(state.scene.place, state.lang)
  const seen = new Map<string, PlaceView>()

  const add = (entry: PlaceEntry) => {
    const key = `${entry.name.fa}|${entry.name.en}`
    if (seen.has(key)) return
    seen.set(key, {
      key,
      name: entry.name,
      note: entry.note,
      current: entry.name.fa === current || entry.name.en === resolveLoc(state.scene.place, 'en'),
    })
  }

  for (const place of state.world.places) add(place)
  // The scene is always in the list, even on a save that predates the record.
  add({
    id: 'here',
    name: state.scene.place,
    note: state.scene.weather ?? { fa: '', en: '' },
    day: state.scene.day,
    time: state.scene.time,
  })

  return [...seen.values()].sort((a, b) => Number(b.current) - Number(a.current))
}

/** Record the place the player is standing in, once per visit. */
export function rememberPlace(state: GameState): GameState {
  const here = state.scene.place
  // «مخزن شرقی» and «مخزن شرقی » are the same place; so are two spellings that
  // differ only by a ZWNJ. The register is keyed on the normalised name.
  const key = normaliseName(here.fa)
  const exists = state.world.places.some(
    (place) => normaliseName(place.name.fa) === key || normaliseName(place.name.en) === normaliseName(here.en),
  )
  if (exists) return state

  const note: Loc = {
    fa: `${state.scene.weather ? `${resolveLoc(state.scene.weather, 'fa')} — ` : ''}اولین بار در روز ${state.scene.day}، ${state.scene.time} این‌جا ایستادی.`,
    en: `${state.scene.weather ? `${resolveLoc(state.scene.weather, 'en')} — ` : ''}first stood here on day ${state.scene.day}, ${state.scene.time}.`,
  }
  const entry: PlaceEntry = {
    id: `place-${state.world.places.length + 1}`,
    name: here,
    note,
    day: state.scene.day,
    time: state.scene.time,
  }
  return { ...state, world: { ...state.world, places: [...state.world.places, entry] } }
}
