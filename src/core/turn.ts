/**
 * One turn of play, end to end: player action → prompt → narrator → reducer.
 *
 * The important property is that a turn always produces a new state, even when
 * the model is missing or hostile. Failures degrade to the offline narrator and
 * leave a trace, so the UI can be honest about what happened.
 *
 * Two channels run through the same pipeline. `scene` is the world, and the
 * clock, the cast's private clocks and drift all move. `mind` is the conversation
 * with the narrator inside the character's head: time is paused, the world may
 * not be changed, and the only thing that can be produced is insight.
 */

import { tickAgendas } from './agents.ts'
import { composeCards } from './cards.ts'
import {
  appendEntry,
  applyDelta,
  drift,
  newId,
  resolveLoc,
  sanitiseCards,
  tickConditions,
} from './engine.ts'
import { offlineTurn } from './offline.ts'
import { advanceClock } from './missions.ts'
import { parseReply } from './parse.ts'
import { assessAttempt, attemptLine } from './resolve.ts'
import type { Attempt } from './resolve.ts'
import { buildPromptBundle } from './prompt.ts'
import type { ActionCard, Channel, GameDelta, GameState, Scene, TurnResult } from './types.ts'
import type { NarratorTransport } from './transport.ts'

export interface RunTurnOptions {
  transport?: NarratorTransport
  /** Disable the offline narrator to surface errors in tests and diagnostics. */
  allowOffline?: boolean
  now?: () => number
  channel?: Channel
}

export interface TurnOutcome {
  state: GameState
  result: TurnResult
}

/** Fields the mind channel is allowed to touch. Everything else is dropped. */
const MIND_SAFE_KEYS: Array<keyof GameDelta> = ['vitals', 'facts', 'resolveFacts']

export function sanitiseMindDelta(delta: GameDelta | undefined): GameDelta | undefined {
  if (!delta) return undefined
  const safe: GameDelta = {}
  for (const key of MIND_SAFE_KEYS) {
    const value = delta[key]
    if (value !== undefined) {
      // Assignment through a union key needs the cast; the keys are known-safe.
      ;(safe as Record<string, unknown>)[key] = value
    }
  }
  // The action row is scene furniture; it survives untouched.
  return Object.keys(safe).length ? safe : undefined
}

/** Thinking costs the body, but the world does not move. */
function mindDrift(state: GameState): GameState {
  const vitals = state.player.vitals
  return {
    ...state,
    player: {
      ...state.player,
      vitals: {
        ...vitals,
        mind: Math.max(0, vitals.mind - 1),
        stamina: Math.max(0, vitals.stamina - 1),
      },
    },
  }
}

export async function runTurn(
  state: GameState,
  input: string,
  card?: ActionCard,
  options: RunTurnOptions = {},
): Promise<TurnOutcome> {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('empty player action')

  const channel: Channel = options.channel ?? 'scene'
  const seed = options.now?.() ?? Date.now()

  const playerEntry = appendEntry(
    state,
    { id: newId('p', seed), role: 'player', channel, text: { fa: trimmed, en: trimmed } },
    seed,
  )
  const staged: GameState = { ...playerEntry, lang: state.lang }

  // The world judges the attempt before the narrator sees it: free text is a
  // command, not a wish, and it can fail on its own merits. The mind channel is
  // a conversation inside the head — the body is not moving, so nothing is rolled.
  const attempt: Attempt | undefined =
    channel === 'scene' ? assessAttempt(staged, trimmed, card) : undefined

  const bundle = buildPromptBundle(staged, trimmed, channel, attempt)
  let reply = offlineTurn({
    state: staged,
    input: trimmed,
    channel,
    ...(card ? { card } : {}),
    ...(attempt ? { attempt } : {}),
  })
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
      reply = offlineTurn({
        state: staged,
        input: trimmed,
        channel,
        ...(card ? { card } : {}),
        ...(attempt ? { attempt } : {}),
      })
    }
  }

  // In the mind channel the world is not editable, whatever the model believes.
  const delta = channel === 'mind' ? sanitiseMindDelta(reply.delta) : reply.delta

  // Cards are always normalised, and when the model does not write the row it is
  // compiled from the state the turn actually produced — the world decides what
  // is possible, not a deck.
  let next = applyDelta(staged, delta)
  const modelCards = delta?.cards?.length ? sanitiseCards(delta.cards) : undefined
  next = { ...next, cards: modelCards ?? next.cards }

  if (channel === 'scene' && attempt && attempt.outcome !== 'success') {
    // A model may write a clean success on a failure band. The prose can drift;
    // the numbers cannot: the world still charges for the attempt.
    const price = attempt.cost
    const scene: Partial<Scene> = {
      time: advanceClock(next.scene.time, price.minutes),
      ...(price.threat
        ? { threat: Math.max(0, Math.min(3, next.scene.threat + price.threat)) as 0 | 1 | 2 | 3 }
        : {}),
    }
    next = applyDelta(next, { scene, vitals: price.vitals })
  }

  if (channel === 'scene') {
    const tick = tickAgendas(next)
    next = tick.state
    for (const [index, development] of tick.developments.entries()) {
      next = appendEntry(
        next,
        {
          id: newId('dev', seed + 10 + index),
          role: 'system',
          channel: 'scene',
          text: { fa: development, en: development },
        },
        seed + 10 + index,
      )
    }
    next = tickConditions(drift({ ...next, turn: next.turn + 1 }))
  } else {
    next = mindDrift({ ...next, turn: next.turn + 1 })
  }

  // One compile, after the clock/cast/ledger have all moved.
  next = { ...next, cards: modelCards ?? composeCards(next) }

  const place = next.scene.place
  next = appendEntry(
    next,
    {
      id: newId('n', seed + 1),
      role: 'narrator',
      channel,
      text: { fa: reply.narration, en: reply.narration },
      place,
    },
    seed + 1,
  )

  const verdict = attempt ? attemptLine(attempt) : undefined
  if (verdict) {
    next = appendEntry(
      next,
      { id: newId('c', seed + 3), role: 'system', channel, text: verdict, place },
      seed + 3,
    )
  }

  if (reply.aside) {
    next = appendEntry(
      next,
      { id: newId('s', seed + 2), role: 'system', channel, text: reply.aside, place },
      seed + 2,
    )
  }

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
      const where = entry.channel === 'mind' ? ' (mind)' : ''
      return `[day ${entry.day} ${entry.time}]${where} ${who}: ${resolveLoc(entry.text, state.lang)}`
    })
    .join('\n\n')
}
