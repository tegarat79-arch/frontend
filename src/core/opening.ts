/**
 * The opening scene, written by the narrator from the player's own words.
 *
 * There is no opening paragraph in the build and no fixed situation to open in.
 * The brief is the origin form: who this person is, in the words they used, plus
 * the one instruction that matters — the city is theirs to invent, and whatever
 * they invent has to be recorded so the next turn remembers it.
 *
 * If the narrator cannot answer, the session does not open. An empty page with a
 * reason beats a scene the build wrote.
 */

import { appendEntry, applyDelta, newId, sanitiseCards } from './engine.ts'
import { composeCards } from './cards.ts'
import { originDigest } from './origin.ts'
import { parseReply } from './parse.ts'
import { repairScript } from './script.ts'
import { checkProse, qualityDirective } from './quality.ts'
import { buildSystemPrompt, capFromMessage, notePromptCap, promptCap } from './prompt.ts'
import { NarratorUnavailable } from './turn.ts'
import type { NarratorTransport } from './transport.ts'
import type { GameState } from './types.ts'

const OPENING_ORDER: Record<'fa' | 'en', string> = {
  fa: [
    'این اولین پاراگرافِ بازی است: صحنه را از همین‌جا باز کن.',
    'جهان تازه است و خالی — شهر، ساعت، هوا، آدم‌ها و اشیا را خودت بساز؛ هیچ‌کدام از پیش نوشته نشده‌اند.',
    'اگر جایی را که در آن ایستاده‌اند گفته‌اند، صحنه را دقیقاً همان‌جا باز کن و جابه‌جا نکن.',
    'دوم‌شخص، زمان حال، ملموس. سه تا شش جمله. بدون مقدمه‌چینی و بدون توضیحِ جهان.',
    'در delta اول، place و weather و time و threat را پر کن، و هر آدم یا شیئی را که اسم بردی با addCharacters و addItems ثبت کن تا فراموش نشود.',
    'پاسخ را در همان قالب JSON بده (narration، delta، cards) — نه چیز دیگری.',
  ].join(' '),
  en: [
    'This is the first paragraph of the game: open the scene here.',
    'The world is new and empty — the city, the hour, the weather, the people and the objects are yours to invent; none of them is written in advance.',
    'If they said where they are standing, open exactly there — do not move them.',
    'Second person, present tense, concrete. Three to six sentences. No preamble, no world-building exposition.',
    'In the first delta, fill place, weather, time and threat, and record every person and object you name with addCharacters and addItems so it survives.',
    'Answer in the same JSON shape (narration, delta, cards) — nothing else.',
  ].join(' '),
}

export interface OpenSceneOptions {
  transport: NarratorTransport
  now?: () => number
  /** A second opinion when the first scene is not readable (see `quality.ts`). */
  fallbackModel?: string
}

export async function openScene(state: GameState, options: OpenSceneOptions): Promise<GameState> {
  const lang = state.lang
  const brief = [originDigest(state, lang)].filter(Boolean).join('\n')
  const order = `\n\nOPENING\n${OPENING_ORDER[lang]}`
  const system = `${buildSystemPrompt(state, 'scene', undefined, '', undefined, promptCap() ? { maxChars: promptCap()! - order.length } : {})}${order}`

  const messages = [
    {
      role: 'user' as const,
      content:
        brief ||
        (lang === 'fa'
          ? 'هیچ‌چیز از این آدم نوشته نشده و هیچ‌چیز از این شهر. از همین‌جا بساز.'
          : 'Nothing has been written about this person and nothing about this city. Start from here.'),
    },
  ]

  /** One scene, and what was wrong with it if anything was (see `quality.ts`). */
  const askOnce = async (system: string, model?: string) => {
    const response = await options.transport({
      system,
      messages,
      lang,
      maxTokens: 1_600,
      ...(model ? { model } : {}),
    })
    const parsed = parseReply(response.raw)
    const spoken = parsed.narration
    const prose = repairScript(spoken, lang)
    const quality = checkProse(spoken, prose, lang, { minWords: 80 })
    return { raw: response.raw, parsed, prose, quality, model: response.model }
  }

  const ask = async (system: string): Promise<string> => {
    const first = await askOnce(system)
    if (first.quality.ok) return first.raw
    const fault = first.quality.fault!
    const corrected = await askOnce(`${system}\n\n${qualityDirective(fault, lang)}`)
    if (corrected.quality.ok) return corrected.raw
    const alt = options.fallbackModel
    if (alt) {
      try {
        const second = await askOnce(
          `${system}\n\n${qualityDirective(corrected.quality.fault ?? fault, lang)}`,
          alt,
        )
        if (second.quality.ok) return second.raw
        if (second.quality.words > first.quality.words && second.quality.fault !== 'language') {
          return second.raw
        }
      } catch {
        // The second opinion did not answer at all; the first is still on the table.
      }
    }
    if (corrected.quality.fault === 'language') {
      throw new Error(
        lang === 'fa'
          ? 'the model answered in another language and would not stay in Persian'
          : 'the model answered in another language and would not stay in English',
      )
    }
    return corrected.quality.words >= first.quality.words ? corrected.raw : first.raw
  }

  let raw: string
  try {
    raw = await ask(system)
  } catch (error) {
    // A 413 that quotes a ceiling is a request to shrink, not a failure to report.
    const cap = capFromMessage(error instanceof Error ? error.message : '')
    if (!cap) {
      throw new NarratorUnavailable(
        error instanceof Error ? error.message : 'the narrator did not answer',
        'failed',
      )
    }
    notePromptCap(cap)
    try {
      raw = await ask(
        `${buildSystemPrompt(state, 'scene', undefined, '', undefined, { maxChars: cap - order.length })}${order}`,
      )
    } catch (retry) {
      throw new NarratorUnavailable(
        retry instanceof Error ? retry.message : 'the narrator did not answer',
        'failed',
      )
    }
  }

  const reply = parseReply(raw)
  const narration = repairScript(reply.narration, lang).trim()
  if (!narration) {
    // Say what came back, not just that it was unusable: a reply cut off mid-JSON
    // and a reply that is only a payload need different repairs, and the difference
    // is visible in the first eighty characters.
    const head = raw.replace(/\s+/g, ' ').slice(0, 120)
    throw new NarratorUnavailable(
      `the narrator answered with an empty scene (${raw.length} chars, beginning: ${head})`,
      'failed',
    )
  }

  const seed = options.now?.() ?? Date.now()
  const next = appendEntry(
    state,
    {
      id: newId('o', seed),
      role: 'narrator',
      channel: 'scene',
      text: { fa: narration, en: narration },
      source: 'model',
    },
    seed,
  )

  // The first delta is where the city comes into existence: place, weather, hour,
  // threat, the people in the room and the things in reach. Without it the world
  // stays empty, so it is applied here exactly like a turn's delta.
  const withDelta = reply.delta ? applyDelta(next, reply.delta) : next
  const modelCards = reply.delta?.cards?.length ? sanitiseCards(reply.delta.cards) : undefined
  const cards = modelCards ?? composeCards(withDelta).slice(0, 3)
  return { ...withDelta, cards: cards.slice(0, 3) }
}
