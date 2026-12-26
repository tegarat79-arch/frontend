/**
 * One turn of play, end to end: player action → prompt → narrator → reducer.
 *
 * The important property is that a turn always produces a new state, even when
 * the model is missing or hostile. Failures degrade to the offline narrator and
 * leave a trace, so the UI can be honest about what happened.
 */

import { appendEntry, applyDelta, drift, newId, resolveLoc, sanitiseCards, tickConditions } from './engine.ts'
import { offlineTurn } from './offline.ts'
import { parseReply } from './parse.ts'
import { buildPromptBundle } from './prompt.ts'
import type { ActionCard, GameState, TurnResult } from './types.ts'
import type { NarratorTransport } from './transport.ts'

export interface RunTurnOptions {
  transport?: NarratorTransport
  /** Disable the offline narrator to surface errors in tests and diagnostics. */
  allowOffline?: boolean
  now?: () => number
}

export interface TurnOutcome {
  state: GameState
  result: TurnResult
}

export async function runTurn(
  state: GameState,
  input: string,
  card?: ActionCard,
  options: RunTurnOptions = {},
): Promise<TurnOutcome> {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('empty player action')

  const seed = options.now?.() ?? Date.now()
  const playerEntry = appendEntry(
    state,
    { id: newId('p', seed), role: 'player', text: { fa: trimmed, en: trimmed } },
    seed,
  )
  const staged: GameState = { ...playerEntry, lang: state.lang }

  const bundle = buildPromptBundle(staged, trimmed)
  let reply = offlineTurn({ state: staged, input: trimmed, ...(card ? { card } : {}) })
  let source: TurnResult['source'] = 'offline'
  let fallbackReason: string | undefined

  if (options.transport) {
    try {
      const response = await options.transport({
        system: bundle.system,
        messages: bundle.messages,
        lang: staged.lang,
      })
      reply = parseReply(response.raw)
      source = 'model'
    } catch (error) {
      if (options.allowOffline === false) throw error
      fallbackReason = error instanceof Error ? error.message : 'narrator unavailable'
      reply = offlineTurn({ state: staged, input: trimmed, ...(card ? { card } : {}) })
    }
  }

  // Cards are always normalised: a model may return six broken cards, and the
  // row is the one surface where a bad shape is visible to the player.
  let next = applyDelta(staged, reply.delta)
  next = { ...next, cards: sanitiseCards(next.cards) }

  const place = next.scene.place
  next = appendEntry(
    next,
    {
      id: newId('n', seed + 1),
      role: 'narrator',
      text: { fa: reply.narration, en: reply.narration },
      place,
    },
    seed + 1,
  )

  if (reply.aside) {
    next = appendEntry(
      next,
      { id: newId('s', seed + 2), role: 'system', text: reply.aside, place },
      seed + 2,
    )
  }

  next = tickConditions(drift({ ...next, turn: next.turn + 1 }))

  return {
    state: next,
    result: { reply, source, ...(fallbackReason ? { fallbackReason } : {}) },
  }
}

/** Story-so-far, used when exporting a session or seeding a new one. */
export function transcript(state: GameState): string {
  return state.log
    .map((entry) => {
      const who = entry.role === 'player' ? resolveLoc(state.player.name, state.lang) : entry.role
      return `[day ${entry.day} ${entry.time}] ${who}: ${resolveLoc(entry.text, state.lang)}`
    })
    .join('\n\n')
}
