/**
 * A turn with a narrator that answers.
 *
 * `runTurn` now demands a transport — the game has no local narrator to fall back
 * on — so tests say where their prose comes from, out loud. `play()` is that
 * sentence for the many tests that only care about the world: it wraps the
 * scripted fixture in a transport and hands back everything `runTurn` does.
 */

import { runTurn } from '../core/turn.ts'
import type { RunTurnOptions, TurnOutcome } from '../core/turn.ts'
import type { NarrateRequest, NarrateResponse } from '../core/transport.ts'
import type { ActionCard, GameState } from '../core/types.ts'
import { appendEntry } from '../core/engine.ts'
import { assessAttempt } from '../core/resolve.ts'
import { inspectItem, inspectionTarget } from '../core/kit.ts'
import { scriptedReply } from './mockNarrator.ts'

export async function play(
  state: GameState,
  input: string,
  card?: ActionCard,
  options: Partial<RunTurnOptions> = {},
): Promise<TurnOutcome> {
  // A test that brings its own narrator keeps it; the scripted one is the default.
  const scripted = async (request: NarrateRequest): Promise<NarrateResponse> => {
    void request
    const channel = options.channel ?? 'scene'
    const trimmed = input.trim()
    // The same reads the pipeline makes before it asks the narrator, so the
    // fixture answers the situation rather than just the sentence.
    const attempt = channel === 'scene' ? assessAttempt(state, trimmed, card) : undefined
    const target = channel === 'scene' ? inspectionTarget(trimmed, state.inventory, state.lang) : undefined
    const inspection = target ? inspectItem(target, state) : undefined
    // The fixture sees the thread *after* the player's line, which is what the
    // pipeline hands a real narrator (their sentence is the last message).
    const staged = appendEntry(
      state,
      { id: 'p-probe', role: 'player', channel, text: { fa: trimmed, en: trimmed } },
      1,
    )
    const reply = scriptedReply({
      state: staged,
      input: trimmed,
      channel,
      ...(card ? { card } : {}),
      ...(attempt ? { attempt } : {}),
      ...(inspection ? { inspection } : {}),
    })
    return { raw: JSON.stringify(reply), source: 'model' }
  }
  return runTurn(state, input, card, { ...options, transport: options.transport ?? scripted })
}
