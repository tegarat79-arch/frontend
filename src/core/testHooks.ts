/** Small exports the tests need from modules whose internals stay private. */
import { fillBrief } from './opening.ts'
import type { GameState } from './types.ts'

export function fillBriefForTest(state: GameState): string {
  return fillBrief(
    [
      `${state.scene.place.fa}`,
      `${state.characters.find((c) => c.presence === 'present')?.name.fa ?? ''}`,
      '{{companion}} {{gatekeeper}} {{keeper}} {{water}}',
    ].join(' '),
    state,
  )
}
