/**
 * The state a session begins in: nothing.
 *
 * There is no cast, no bag, no district, no deadline and no incident — nothing
 * written before the player's first word. Whatever the game starts with comes from
 * two places only: the origin form (their own answers, in their own words) and the
 * narrator, which invents the city as it writes the first paragraph and records
 * what it invented through the delta.
 *
 * This file used to hold an authored world, and every session began inside it: the
 * same three people, the same three incidents, the same rifle in the bag. A city
 * that is already written cannot be invented, and a player who was handed a story
 * did not start one.
 */

import { STARTING_SKILLS } from './skills.ts'
import type { GameState } from './types.ts'

export const SCENARIO_ID = 'ashfall'
export const SCENARIO_TITLE = { fa: 'خاکستر', en: 'Ashfall' }

/** An empty place: the narrator fills it in the first delta. */
const unstated = () => ({ fa: '', en: '' })

export function freshState(lang: 'fa' | 'en', seed = Date.now() % 100000): GameState {
  return {
    version: 1,
    lang,
    seed,
    turn: 0,
    scene: {
      day: 1,
      // No hour, no weather, no place, no threat level: all of it is the first
      // thing the narrator has to decide, and it is recorded in the delta.
      time: '',
      place: unstated(),
      weather: unstated(),
      threat: 0,
    },
    player: {
      name: { fa: 'تو', en: 'You' },
      // A body with numbers on it, not a story: no wound, no thirst, no condition.
      vitals: { health: 80, mind: 60, stamina: 50, hunger: 30, thirst: 30 },
      conditions: [],
      skills: STARTING_SKILLS,
    },
    inventory: [],
    relations: [],
    characters: [],
    facts: [],
    missions: [],
    edges: [],
    cards: [],
    decisions: [],
    dossier: [],
    chronicle: [],
    world: { attention: 0, ripples: [], beats: [], places: [] },
    log: [],
  }
}
