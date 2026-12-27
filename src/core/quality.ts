/**
 * Whether a reply is prose the player can read.
 *
 * The shipped narrator (`nvidia/nemotron-3.5-super-vl:free`) is fast to please and
 * uneven to trust: sometimes it answers in English, sometimes a third of the words
 * arrive in another script, sometimes it writes ninety words of nothing and calls
 * it a scene. None of that can be judged by taste in a build with no author in it —
 * but all of it can be measured, and a measured fault is worth one more ask.
 *
 * What is measured here is only shape: which letters, how many words, whether the
 * same phrase is being repeated. Nothing in this file decides what the story says.
 */

import type { Lang } from './types.ts'

export type ProseFault = 'language' | 'script' | 'length' | 'loop'

export interface ProseQuality {
  ok: boolean
  fault?: ProseFault
  /** Words in the repaired prose. */
  words: number
  /** Share of letters that are Persian, 0–1. */
  persian: number
  /** Share of the raw reply that had to be cut out, 0–1. */
  cut: number
}

const PERSIAN_LETTERS = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g
const ANY_LETTER = /\p{L}/gu

const letters = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

/**
 * The same few words over and over. A model that has lost the thread repeats its
 * last sentence instead of finishing the thought, and the repetition is the signal.
 */
function loops(text: string): boolean {
  const tokens = text
    .toLowerCase()
    .replace(/[.,!?؟،؛:«»"'()]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1)
  if (tokens.length < 24) return false
  const counts = new Map<string, number>()
  for (let index = 0; index + 3 <= tokens.length; index += 1) {
    const shingle = tokens.slice(index, index + 4).join(' ')
    counts.set(shingle, (counts.get(shingle) ?? 0) + 1)
  }
  return [...counts.values()].some((count) => count >= 3)
}

export interface QualityFloor {
  /** Below this the scene is a fragment, not a scene. */
  minWords: number
}

/**
 * Judge one answer.
 *
 * `spoken` is the narration as the model wrote it, `repaired` the same prose after
 * the script repair (they are the same string when nothing was cut). A reply that
 * was mostly *made of* foreign letters is not a Persian scene with typos — it is a
 * different answer, and it is worth asking again.
 *
 * The comparison is narration-to-narration on purpose: the raw reply also carries
 * the delta, and measuring the prose against the JSON around it would report a cut
 * on every healthy turn.
 */
export function checkProse(
  spoken: string,
  repaired: string,
  lang: Lang,
  floor: QualityFloor,
): ProseQuality {
  const total = letters(repaired, ANY_LETTER)
  const persian = total > 0 ? letters(repaired, PERSIAN_LETTERS) / total : 0
  const cut = spoken.length > 0 ? Math.max(0, 1 - repaired.length / spoken.length) : 0
  const count = words(repaired)

  if (lang === 'fa' && total > 0 && persian < 0.55) {
    return { ok: false, fault: 'language', words: count, persian, cut }
  }
  if (lang === 'fa' && cut > 0.18) {
    return { ok: false, fault: 'script', words: count, persian, cut }
  }
  if (count < floor.minWords) {
    return { ok: false, fault: 'length', words: count, persian, cut }
  }
  if (loops(repaired)) {
    return { ok: false, fault: 'loop', words: count, persian, cut }
  }
  return { ok: true, words: count, persian, cut }
}

/**
 * What to add to the system prompt for the second ask, per fault.
 *
 * One line, imperative, and about the fault that was measured — not a general
 * lecture, which is what the first prompt already is.
 */
export function qualityDirective(fault: ProseFault, lang: Lang): string {
  const fa = lang === 'fa'
  if (fault === 'language') {
    return fa
      ? '\n\nCORRECTION\nThe last answer was not in Persian. Write this one entirely in Persian, every word, no English sentence and no English filler.'
      : '\n\nCORRECTION\nThe last answer was not in {{LANG}}. Write this one entirely in {{LANG}}.'
  }
  if (fault === 'script') {
    return fa
      ? '\n\nCORRECTION\nThe last answer was full of letters from other scripts. Persian letters only: no Latin, Cyrillic, Hindi, Korean, Chinese or Japanese letters inside a word or between words.'
      : '\n\nCORRECTION\nThe last answer carried letters from other scripts. One script only.'
  }
  if (fault === 'loop') {
    return fa
      ? '\n\nCORRECTION\nThe last answer repeated itself. Say it once, then move: one new fact, one new image, one consequence per paragraph.'
      : '\n\nCORRECTION\nThe last answer repeated itself. Say it once, then move on.'
  }
  return fa
    ? '\n\nCORRECTION\nThe last answer was too short to be a scene. Write 180–280 words in four to six short paragraphs: what the body meets, what changes in the room, what someone does, and what it costs. Concrete, no summary, no list.'
    : '\n\nCORRECTION\nThe last answer was too short. Write four to six short paragraphs, 180–280 words, concrete, no summary.'
}
