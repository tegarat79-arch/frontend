/**
 * The starting situation of a session.
 *
 * Nothing about the city is authored here any more: the cast, the bag, the places
 * and the events are drawn from the seed in `worldgen.ts`, and the opening is one
 * of five entry points with this session's names filled in. This module is the
 * name the rest of the app calls, so a future change of *how* a world is built
 * does not reach into the store.
 */

import { generateState, SCENARIO_ID, SCENARIO_TITLE } from './worldgen.ts'
import type { GameState } from './types.ts'

export { SCENARIO_ID, SCENARIO_TITLE }

export function freshState(lang: 'fa' | 'en', seed = Date.now() % 100000): GameState {
  return generateState(lang, seed)
}
