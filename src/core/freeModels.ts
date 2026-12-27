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

export const FREE_MODELS: FreeModel[] = [
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super VL',
    note: {
      fa: 'چندوجهی ۱۲۰B با ۱ میلیون بافت؛ پیش‌فرض. استدلالش پیش‌فرض روشن است، پس نوبت‌ها کمی کندتر شروع می‌شوند',
      en: '120B multimodal with a 1M window; the default. Reasoning is on by default, so first turns are slower',
    },
  },
  {
    id: 'z-ai/glm-5:free',
    label: 'GLM-5',
    note: { fa: 'چندزبانهٔ قوی؛ پیشنهاد پیش‌فرض برای روایت فارسی', en: 'Strong multilingual; the default recommendation for Persian prose' },
  },
  {
    id: 'deepseek/deepseek-r1-0528:free',
    label: 'DeepSeek R1',
    note: { fa: 'استدلالی؛ صحنه‌های پیچیده را بهتر می‌بندد، کندتر است', en: 'Reasoning model; holds complex scenes, slower per turn' },
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'Llama 3.3 70B',
    note: { fa: 'سریع و سبک؛ فارسی‌اش متوسط است', en: 'Fast and light; Persian is middling' },
  },
  {
    id: 'minimax/minimax-m2.5:free',
    label: 'MiniMax M2.5',
    note: { fa: 'بافت بلند؛ برای نشست‌های طولانی', en: 'Long context; good for long sessions' },
  },
  {
    id: 'google/gemma-3-27b-it:free',
    label: 'Gemma 3 27B',
    note: { fa: 'خروجی کوتاه؛ برای نوبت‌های سریع', en: 'Short outputs; quick turns' },
  },
  {
    id: 'mistralai/mistral-small-3.1-24b-instruct:free',
    label: 'Mistral Small 3.1',
    note: { fa: 'سبک‌ترین گزینه', en: 'The lightest option' },
  },
]

export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl:free'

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
  if (wanted && ids.includes(wanted)) return wanted
  const known = FREE_MODELS.map((model) => model.id).find((id) => ids.includes(id))
  if (known) return known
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
