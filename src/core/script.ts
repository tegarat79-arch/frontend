/**
 * The letters a Persian sentence is made of.
 *
 * Nemotron 3.5 Super VL — the model this build ships as the narrator — has a 1M
 * context and a habit: every few sentences it splices a fragment of another script
 * into the middle of a Persian word. A real reply from the live gateway:
 *
 *   «آفتاب صبح روی باطنی آجرها می-ciocchiد و گर्मی‌شان به کف‌های پاتوهای لاغرت
 *    می‌رسد … 도시 خالی است»
 *
 * Nothing is wrong with the story; four words have been replaced by a Latin, a
 * Cyrillic, a Devanagari and a Hangul cluster. Dropping those clusters costs the
 * paragraph almost nothing and gives back a sentence that can be read. This is
 * mechanical repair of the *script*, not of the prose: no word is chosen here.
 */

/** Persian/Arabic-Persian letters, including presentation forms. */
const PERSIAN = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

/**
 * Letters from scripts a Persian sentence should not contain: Latin (with the
 * accents), Greek, Cyrillic, Armenian, Hebrew, Thai, Devanagari and the rest of the
 * Indic blocks, Hangul, kana, and CJK.
 */
const FOREIGN =
  /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u052F\u0530-\u058F\u0590-\u05FF\u0E00-\u0E7F\u0900-\u0D7F\u0E80-\u0EFF\u10A0-\u10FF\u1E00-\u1EFF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/

const hasPersian = (text: string) => PERSIAN.test(text)

/** Is this string written in Persian letters? Used to refuse an English field. */
export function inPersian(text: string | undefined): boolean {
  return typeof text === 'string' && hasPersian(text)
}
const hasForeign = (text: string) => FOREIGN.test(text)

/**
 * Remove foreign-script clusters from Persian prose.
 *
 * A cluster glued into a Persian word (`می-ciocchiد`) is cut out and the word is
 * left whole around it. A token that is nothing but foreign letters is a leaked
 * word, and it goes with its surrounding spacing. Anything else — digits,
 * punctuation, emoji, the Persian letters themselves — is untouched, and text in a
 * language that is not Persian is returned exactly as it came.
 */
export function repairScript(text: string, lang: string): string {
  // Nothing Persian to protect, or nothing to repair: leave it exactly as it is. A
  // reply written entirely in another language is a different failure, and emptying
  // it here would turn a bad answer into no answer at all.
  if (lang !== 'fa' || !text || !hasPersian(text) || !hasForeign(text)) return text

  const kept = text
    .split(/\s+/)
    .map((token) => {
      if (!hasForeign(token)) return token
      if (hasPersian(token)) return token
      // A token that is nothing but foreign letters is a leaked word: the word goes,
      // the punctuation it was carrying stays (`… می‌بیند (Drawing).` keeps the full
      // stop that ends the sentence).
      const punctuation = token.replace(/[^.!?…]/gu, '')
      return punctuation.length > 0 && punctuation.length <= 3 ? punctuation : ''
    })
    .filter((token) => token.length > 0)

  const rebuilt = kept
    .map((token) => {
      if (!hasForeign(token)) return token
      // Cut every foreign run out of the token; the Persian letters on both sides
      // stay, because they are the word.
      return token.replace(new RegExp(`[^\\p{L}]*${FOREIGN.source}[^\\p{L}\\u060C\\u061B\\u061F]*`, 'gu'), '')
    })
    .filter((token) => hasPersian(token) || !hasForeign(token))

  return rebuilt
    .join(' ')
    // The cuts leave gaps: `و  به` and `… ،` are not how Persian spaces.
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([،؛؟!:»).])/g, '$1')
    .replace(/([«(])\s+/g, '$1')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}
