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
