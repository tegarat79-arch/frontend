/**
 * The opening scene, written by the narrator.
 *
 * There is no opening paragraph in the build. A new session knows where it is,
 * what the hour smells like and who is standing there — that is the brief — and
 * the narrator turns that into the first paragraph. If the narrator cannot answer,
 * the session does not open: an empty page with a reason beats five authored
 * scenes that are the same every time and are not the game's story to tell.
 */

import { appendEntry, newId } from './engine.ts'
import { openingById } from './openings.ts'
import { parseReply } from './parse.ts'
import { buildSystemPrompt } from './prompt.ts'
import { NarratorUnavailable } from './turn.ts'
import type { NarratorTransport } from './transport.ts'
import type { GameState } from './types.ts'

const OPENING_ORDER: Record<'fa' | 'en', string> = {
  fa: [
    'این اولین پاراگرافِ بازی است: صحنه را از همین‌جا باز کن.',
    'قواعد: دوم‌شخص، زمان حال، ملموس. سه تا شش جمله. بدون مقدمه‌چینی و بدون توضیحِ جهان.',
    'بازیکن همین حالا چشم باز کرده؛ چیزی که می‌بیند، می‌شنود و بویش را حس می‌کند بنویس.',
    'با یک چیز مشخص تمامش کن که می‌شود به آن دست زد یا از آن ترسید.',
    'پاسخ را در همان قالب JSON بده (narration، delta، cards) — نه چیز دیگری.',
  ].join(' '),
  en: [
    'This is the first paragraph of the game: open the scene here.',
    'Rules: second person, present tense, concrete. Three to six sentences. No preamble, no world-building exposition.',
    'The player has just opened their eyes; write what they see, hear and smell.',
    'End on one specific thing that can be touched or feared.',
    'Answer in the same JSON shape (narration, delta, cards) — nothing else.',
  ].join(' '),
}

export interface OpenSceneOptions {
  transport: NarratorTransport
  now?: () => number
}

/**
 * The brief the narrator is given is a template with this session's names in it.
 *
 * The five entry points are fixed places to come in (a terminal, a stair, a
 * laundry, a shed, a yard); everyone named in them is filled from the cast the
 * seed drew, so the scene never introduces a person this run has not got.
 */
export function fillBrief(text: string, state: GameState): string {
  const nameOf = (id: string) => state.characters.find((entry) => entry.id === id)?.name ?? { fa: '', en: '' }
  const water = state.missions.find((entry) => entry.id === 'water')
  const slots: Record<string, string> = {
    companion: nameOf('companion').fa,
    gatekeeper: nameOf('gatekeeper').fa,
    keeper: nameOf('keeper').fa,
    water: water?.place?.fa ?? '',
  }
  return text.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => slots[key] ?? whole)
}

export async function openScene(state: GameState, options: OpenSceneOptions): Promise<GameState> {
  const opening = openingById(state.opening)
  const lang = state.lang
  const brief = fillBrief(
    [`${opening.place[lang]} — ${opening.time}`, opening.weather[lang], opening.brief[lang]].join('\n'),
    state,
  )

  const system = `${buildSystemPrompt(state)}\n\nOPENING\n${OPENING_ORDER[lang]}`

  let raw: string
  try {
    const response = await options.transport({
      system,
      messages: [{ role: 'user', content: brief }],
      lang,
    })
    raw = response.raw
  } catch (error) {
    throw new NarratorUnavailable(
      error instanceof Error ? error.message : 'the narrator did not answer',
      'failed',
    )
  }

  const reply = parseReply(raw)
  const narration = reply.narration.trim()
  if (!narration) {
    throw new NarratorUnavailable('the narrator answered with an empty scene', 'failed')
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
  return { ...next, cards: reply.delta?.cards ?? next.cards }
}
