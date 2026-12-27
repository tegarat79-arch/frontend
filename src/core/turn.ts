/**
 * One turn of play, end to end: player action → prompt → narrator → reducer.
 *
 * There is no local narrator. If the model is missing, the turn does not happen:
 * it throws `NarratorUnavailable` and the state is left exactly as it was. A game
 * that invents dialogue when its narrator is absent is not a game with a fallback,
 * it is a hard-coded story wearing one.
 *
 * Two channels run through the same pipeline. `scene` is the world, and the
 * clock, the cast's private clocks and drift all move. `mind` is the conversation
 * with the narrator inside the character's head: time is paused, the world may
 * not be changed, and the only thing that can be produced is insight.
 */

import { tickAgendas } from './agents.ts'
import { addNote } from './dossier.ts'
import { rememberTurn } from './chronicle.ts'
import { composeCards } from './cards.ts'
import {
  inspectItem,
  inspectionTarget,
  useWear,
  weatherWear,
} from './kit.ts'
import type { Inspection } from './kit.ts'
import { rememberPlace } from './directory.ts'
import { ageRipples, consequences, settleAttention, stir } from './ripple.ts'
import { practise } from './skills.ts'
import { exertionOf } from './traits.ts'
import { worldPulse } from './worldbeat.ts'
import {
  appendEntry,
  applyDelta,
  drift,
  newId,
  resolveLoc,
  sanitiseCards,
  tickConditions,
} from './engine.ts'
import { tickClock } from './missions.ts'
import { parseReply } from './parse.ts'
import { repairScript } from './script.ts'
import { checkProse, qualityDirective, type ProseQuality } from './quality.ts'
import { assessAttempt, attemptLine } from './resolve.ts'
import type { Attempt } from './resolve.ts'
import { buildPromptBundle, capFromMessage, notePromptCap } from './prompt.ts'
import type {
  ActionCard,
  Channel,
  GameDelta,
  GameState,
  NarratorReply,
  ResearchNote,
  Scene,
  TurnResult,
} from './types.ts'
import type { NarratorTransport } from './transport.ts'

export type Researcher = (query: string) => Promise<ResearchNote | undefined>

export interface RunTurnOptions {
  /** The only source of prose. Required: there is nothing to fall back to. */
  transport: NarratorTransport
  /**
   * The narrator's research desk. Never awaited before the prose: a lookup
   * requested this turn lands on the state for the *next* one.
   */
  research?: Researcher
  now?: () => number
  channel?: Channel
  /** Recorded on the result, so the UI can name who wrote the turn. */
  model?: string
  /**
   * A second opinion, used when the first answer was measurably broken (English
   * prose, foreign letters inside words, ninety words of nothing, a loop). Only
   * direct mode can aim at a model; the proxy owns its own.
   */
  fallbackModel?: string
}

/** The narrator did not answer. The turn is not written; the state does not move. */
export class NarratorUnavailable extends Error {
  constructor(
    message: string,
    readonly kind: 'missing' | 'failed',
  ) {
    super(message)
    this.name = 'NarratorUnavailable'
  }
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


/**
 * The action row is three cards, always.
 *
 * A row that grows to five pushes the prose off the screen; a row that shrinks to
 * one hides an option the situation really offered. The model's cards come first
 * because they were written for the scene it just wrote, and the compiler fills
 * the rest from the state the turn actually produced — so the row is never empty,
 * never longer than a line, and never the same twice by accident.
 */
function exactlyThree(preferred: ActionCard[] | undefined, state: GameState): ActionCard[] {
  const chosen: ActionCard[] = []
  const seen = new Set<string>()
  for (const card of [...(preferred ?? []), ...composeCards(state)]) {
    const key = `${card.kind}|${resolveLoc(card.title, 'fa')}`
    if (seen.has(key)) continue
    seen.add(key)
    chosen.push(card)
    if (chosen.length === 3) break
  }
  return chosen
}

export async function runTurn(
  state: GameState,
  input: string,
  card: ActionCard | undefined,
  options: RunTurnOptions,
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
  let staged: GameState = { ...playerEntry, lang: state.lang }

  // The world judges the attempt before the narrator sees it: free text is a
  // command, not a wish, and it can fail on its own merits. The mind channel is
  // a conversation inside the head — the body is not moving, so nothing is rolled.
  const attempt: Attempt | undefined =
    channel === 'scene' ? assessAttempt(staged, trimmed, card) : undefined

  // Gear knowledge is earned by handling it, and the engine answers before the
  // narrator writes: the bag and the prose can never disagree about what the
  // player found when they finally took the rifle apart.
  const target = channel === 'scene' ? inspectionTarget(trimmed, staged.inventory, staged.lang) : undefined
  const inspection: Inspection | undefined = target ? inspectItem(target, staged) : undefined
  if (inspection) {
    staged.inventory = staged.inventory.map((item) =>
      item.id === inspection.itemId ? inspection.item : item,
    )
  }

  // Consequences exist before the prose does: a shot that is about to be written
  // already has an echo, a casing and neighbours who heard it.
  const ripplePlan =
    channel === 'scene' ? consequences(staged, trimmed, attempt) : { ripples: [], attention: 0, heardBy: [] }
  if (ripplePlan.ripples.length) {
    staged.world = {
      ...staged.world,
      attention: Math.min(100, staged.world.attention + ripplePlan.attention),
      ripples: [...staged.world.ripples, ...ripplePlan.ripples].slice(-10),
    }
    // The block reacting is part of the state the narrator reads, not a surprise
    // it may ignore.
    const stirred = stir(staged)
    staged = stirred.state
  }

  const bundle = buildPromptBundle(staged, trimmed, channel, attempt, inspection)

  interface Asked {
    parsed: NarratorReply
    quality: ProseQuality
    model?: string
  }

  const askOnce = async (
    system: string,
    messages: typeof bundle.messages,
    model?: string,
  ): Promise<Asked> => {
    const response = await options.transport({
      system,
      messages,
      lang: staged.lang,
      maxTokens: 1_600,
      ...(model ? { model } : {}),
    })
    const parsed = parseReply(response.raw)
    // The shipped narrator leaks fragments of other scripts into Persian words; the
    // repair is mechanical and touches only the letters, never the story.
    const spoken = parsed.narration
    parsed.narration = repairScript(spoken, staged.lang)
    if (!parsed.narration.trim()) throw new Error('the model answered with an empty turn')
    const quality = checkProse(spoken, parsed.narration, staged.lang, {
      minWords: channel === 'scene' ? 55 : 40,
    })
    return { parsed, quality, ...(response.model ? { model: response.model } : {}) }
  }

  const better = (a: Asked, b: Asked): Asked => (b.quality.words >= a.quality.words ? b : a)

  /**
   * One ask — and, if the answer is measurably broken, one more that names the fault.
   *
   * A model that answers in English, or in fragments of four scripts, is not a
   * narrator that "wrote a weird scene": it did not answer the question that was
   * asked, and asking again with the fault quoted is cheaper than showing the player
   * a paragraph they cannot read. If the second ask fails the same way and a second
   * opinion was offered, that model is asked; the answer that is still refused is an
   * honest failure, never a scene.
   */
  const ask = async (system: string, messages: typeof bundle.messages): Promise<Asked> => {
    const first = await askOnce(system, messages)
    if (first.quality.ok) return first
    const fault = first.quality.fault!
    const corrected = await askOnce(`${system}\n\n${qualityDirective(fault, staged.lang)}`, messages)
    if (corrected.quality.ok) return corrected
    let best = better(first, corrected)
    const alt = options.fallbackModel
    if (alt) {
      try {
        const second = await askOnce(
          `${system}\n\n${qualityDirective(corrected.quality.fault ?? fault, staged.lang)}`,
          messages,
          alt,
        )
        if (second.quality.ok) return second
        best = better(best, second)
      } catch {
        // A second opinion that does not answer leaves the first one's answer.
      }
    }
    if (best.quality.fault === 'language') {
      throw new Error(
        'the model answered in another language and would not stay in ' +
          (staged.lang === 'fa' ? 'Persian' : 'English'),
      )
    }
    return best
  }

  let reply: NarratorReply
  let answeredByModel: string | undefined
  try {
    const asked = await ask(bundle.system, bundle.messages)
    reply = asked.parsed
    answeredByModel = asked.model
  } catch (error) {
    // A free tier with a smaller prompt budget than ours is not a dead narrator: it
    // quotes the ceiling, and the same turn is built again to fit it.
    const cap = capFromMessage(error instanceof Error ? error.message : '')
    if (!cap) {
      throw new NarratorUnavailable(
        error instanceof Error ? error.message : 'the narrator did not answer',
        'failed',
      )
    }
    notePromptCap(cap)
    try {
      const slim = buildPromptBundle(staged, trimmed, channel, attempt, inspection, { maxChars: cap })
      const asked = await ask(slim.system, slim.messages)
      reply = asked.parsed
      answeredByModel = asked.model
    } catch (retry) {
      // No fallback. The player gets the reason, not fabricated prose.
      throw new NarratorUnavailable(
        retry instanceof Error ? retry.message : 'the narrator did not answer',
        'failed',
      )
    }
  }
  const source: TurnResult['source'] = 'model'
  const answeredBy = answeredByModel ?? options.model

  // In the mind channel the world is not editable, whatever the model believes.
  const delta = channel === 'mind' ? sanitiseMindDelta(reply.delta) : reply.delta

  // Cards are always normalised, and when the model does not write the row it is
  // compiled from the state the turn actually produced — the world decides what
  // is possible, not a deck.
  let next = applyDelta(staged, delta)

  // The desk runs beside the story, not inside it: the note is on the state
  // before the next prompt is built, and the current scene was written without it.
  const lookup = typeof delta?.lookup === 'string' ? delta.lookup.trim().slice(0, 160) : ''
  if (lookup && options.research) {
    try {
      const note = await options.research(lookup)
      const dossier = addNote(next.dossier, note)
      if (dossier) next = { ...next, dossier }
    } catch {
      // A desk that cannot answer is not an error the story has to report.
    }
  }

  const modelCards = delta?.cards?.length ? sanitiseCards(delta.cards) : undefined
  next = { ...next, cards: modelCards ?? next.cards }

  if (channel === 'scene' && attempt && attempt.outcome !== 'success') {
    // A model may write a clean success on a failure band. The prose can drift;
    // the numbers cannot: the world still charges for the attempt.
    const price = attempt.cost
    const scene: Partial<Scene> = {
      ...tickClock(next.scene.day, next.scene.time, price.minutes),
      ...(price.threat
        ? { threat: Math.max(0, Math.min(3, next.scene.threat + price.threat)) as 0 | 1 | 2 | 3 }
        : {}),
    }
    next = applyDelta(next, { scene, vitals: price.vitals })
  }

  if (channel === 'scene') {
    // Practising is the only thing that moves a level, and it only counts when
    // the attempt actually happened in a scene.
    // Effort has general effects, not just its declared one (the user's point):
    // a haul costs wind and water and leaves a back sore, whether or not the
    // player meant it as training.
    const effort = exertionOf(next, trimmed)
    if (effort) {
      next = applyDelta(next, {
        vitals: effort.vitals,
        ...(effort.condition ? { addConditions: [effort.condition] } : {}),
      })
    }
    next = { ...next, player: { ...next.player, skills: practise(next, trimmed, attempt) } }
    next = rememberPlace(next)

    // Weather and use do their quiet work: nothing announced, everything real.
    const minutes = attempt?.cost.minutes ?? 5
    next = {
      ...next,
      inventory: useWear(weatherWear(next, minutes), trimmed, attempt?.kind ?? 'do'),
    }
    next = ageRipples(settleAttention(next))
    const pulse = worldPulse(next)
    next = pulse.state
    if (pulse.beat) {
      // The world moving is visible, not just recorded: a player should be able
      // to point at the moment the story happened without them.
      next = appendEntry(
        next,
        {
          id: newId('world', seed + 30),
          role: 'system',
          channel: 'scene',
          text: {
            fa: `بیرون از صحنه — ${pulse.beat.text.fa}`,
            en: `Offscreen — ${pulse.beat.text.en}`,
          },
          tags: ['offscreen'],
        },
        seed + 30,
      )
    }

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
          tags: ['offscreen'],
        },
        seed + 10 + index,
      )
    }
    // The chronicle is written before the turn number moves, so its `turn`
    // matches the line the player just read.
    next = rememberTurn(next, trimmed, attempt?.outcome, delta?.chronicle)
    next = tickConditions(drift({ ...next, turn: next.turn + 1 }))
  } else {
    next = mindDrift({ ...next, turn: next.turn + 1 })
  }

  // One compile, after the clock/cast/ledger have all moved, and always three.
  next = { ...next, cards: exactlyThree(modelCards, next) }

  const place = next.scene.place
  next = appendEntry(
    next,
    {
      id: newId('n', seed + 1),
      role: 'narrator',
      channel,
      text: { fa: reply.narration, en: reply.narration },
      place,
      source,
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
    result: { reply, source, ...(answeredBy ? { model: answeredBy } : {}) },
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
