/**
 * Kilo Gateway's anonymous tier.
 *
 * OpenKilo reaches the same gateway with `apiKey: "anonymous"` and no user key,
 * and every model id below ends in `:free`, which is how the gateway marks the
 * no-credential catalogue. The list is a fallback for the settings sheet: when
 * the provider's own `/models` endpoint answers, that response wins.
 */

/**
 * Kilo's OpenAI-compatible gateway root. Endpoints hang off it directly:
 * `<base>/chat/completions`, `<base>/models`.
 * (Kilo also serves `ai-gateway.kilo.ai/api/v1`, which stays acceptable because
 * the endpoint helpers below only strip a pasted `/chat/completions` suffix.)
 */
export const KILO_BASE_URL = 'https://api.kilo.ai/api/gateway'

/** Sent as `Authorization: Bearer anonymous` when the player has no key. */
export const ANONYMOUS_TOKEN = 'anonymous'

export interface FreeModel {
  id: string
  label: string
  note: { fa: string; en: string }
}

/**
 * Ids that answered on 2026-12-26, in the order the picker should prefer them.
 *
 * This is a *fallback*, not the truth: the gateway's own `/models` response wins
 * whenever it answers (`pickModel`), because the catalogue moves. Five ids that
 * used to be listed here — `z-ai/glm-5:free`, `google/gemma-3-27b-it:free`,
 * `deepseek/deepseek-r1-0528:free`, `mini-llama` and `mistral-small` — now answer
 * `404 model_not_found`, which is exactly why the app asks first and remembers
 * only what it was told.
 */
export const FREE_MODELS: FreeModel[] = [
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super VL',
    note: {
      fa: 'پیش‌فرض. بافتِ یک‌میلیونی‌اش یعنی پرامپتِ بلند و صحنهٔ طولانی جا می‌شود؛ فارسی‌اش گاهی کلمهٔ بیگانه قاطی می‌کند',
      en: 'The default. A 1M context, so a long prompt and a long scene both fit; its Persian occasionally mixes in a foreign word',
    },
  },
  {
    id: 'upstage/solar-mini-4-5-free',
    label: 'Solar Mini 4.5',
    note: {
      fa: 'سبک و سریع و فارسی‌اش تمیز است، اما بافتِ کوتاه‌تر و صحنهٔ کوتاه‌تر',
      en: 'Light, fast, clean Persian, but a shorter context and shorter scenes',
    },
  },
  {
    id: 'kilo-auto/free',
    label: 'Auto Free',
    note: {
      fa: 'خودش بین مدل‌های رایگان می‌چرخد؛ ممکن است پشت سر هم مدلی بیفتد که اول فکر می‌کند و دیر جواب می‌دهد، یا سقفِ کاراکتریِ کوچکی داشته باشد',
      en: 'Rotates through the free catalogue; you may land on a model that thinks first and answers late, or one with a small prompt ceiling',
    },
  },
]

export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl:free'

/**
 * The next road, for a reply that was measurably broken (see `quality.ts`).
 *
 * The default narrator is the player's choice and it stays; this is what gets asked
 * when its answer came back in English or in pieces. Solar Mini in practice: a
 * shorter scene, written in Persian, on time.
 */
export function fallbackModel(current?: string): string | undefined {
  return FREE_MODELS.map((model) => model.id).find((id) => id !== current && !id.startsWith('kilo-auto/'))
}

/**
 * Models this build used to choose by itself. A save that still names one of them
 * never really chose it — it inherited it — so `loadSettings` moves it to the
 * current default instead of pinning a session to a model the player never picked.
 */
export const RETIRED_DEFAULT_MODELS = ['upstage/solar-mini-4-5-free']

/** One row of `<base>/models`, narrowed to what the picker needs. */
export interface CatalogueEntry {
  id?: string
  isFree?: boolean
}

/**
 * Choose a model that the gateway *says it has*.
 *
 * The catalogue moves under us: a `:free` id that worked last month can vanish,
 * and a narration request against a vanished id comes back as a provider error in
 * the middle of a scene. So the boot probe reads `/models` and this picks, in
 * order: the configured model if it is still listed → any known free model that
 * is listed → any listed model the gateway marks `isFree` (skipping the
 * auto-router, whose upstream rotates per request and is harder to reason
 * about) → the auto-router itself → the first listed id.
 */
export function pickModel(
  entries: CatalogueEntry[] | undefined,
  preferred?: string,
): string | undefined {
  const rows = Array.isArray(entries) ? entries : []
  const ids = rows
    .map((entry) => (typeof entry?.id === 'string' ? entry.id : ''))
    .filter((id): id is string => id.length > 0)
  const wanted = preferred?.trim()
  // A model the player picked from *our* list is their call, and it is respected —
  // except the auto router. Its upstream changes per request, and one of those
  // upstreams imposes a 16 000-character prompt ceiling that rejected every scene
  // this build sent it (`413 PAYLOAD_TOO_LARGE`, "free Classic API"). A concrete id
  // is a promise; "auto" is a lottery with a different rulebook every draw.
  if (
    wanted &&
    ids.includes(wanted) &&
    !wanted.startsWith('kilo-auto/') &&
    FREE_MODELS.some((model) => model.id === wanted)
  ) {
    return wanted
  }
  // Anything else that still lists is tried after the ones we know answer with
  // prose. A remembered exotic id (an older default, a hand-typed one) must not
  // get in front of a model that was measured to work — that is exactly how a
  // working gateway produced empty turns.
  const known = FREE_MODELS.map((model) => model.id).find((id) => ids.includes(id))
  if (known) return known
  if (wanted && ids.includes(wanted)) return wanted
  const auto = ids.includes('kilo-auto/free') ? 'kilo-auto/free' : undefined
  const free = rows.find(
    (entry) =>
      typeof entry?.id === 'string' &&
      entry.isFree === true &&
      !entry.id.startsWith('kilo-auto/'),
  )
  return free?.id ?? auto ?? ids[0]
}

/** `<base>/chat/completions`, tolerant of a base URL pasted with the path on it. */
export function chatEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '')
  return `${trimmed}/chat/completions`
}

/** `<base>/models` — the catalogue the settings sheet lists. */
export function modelsEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/i, '')
  return `${trimmed}/models`
}

/**
 * The free half of a `/models` answer, in the order it was listed.
 *
 * The gateway marks them several ways (`isFree: true`, a `:free` suffix, a
 * `-free` suffix), so all three are accepted; the settings sheet shows whatever
 * this returns instead of a hand-written list that goes stale.
 */
export function freeCatalogueFrom(entries: CatalogueEntry[] | undefined): string[] {
  const rows = Array.isArray(entries) ? entries : []
  return rows
    .filter((entry) => typeof entry?.id === 'string' && entry.id.length > 0)
    .filter(
      (entry) =>
        entry.isFree === true ||
        (entry.id as string).endsWith(':free') ||
        (entry.id as string).endsWith('-free'),
    )
    .map((entry) => entry.id as string)
}
