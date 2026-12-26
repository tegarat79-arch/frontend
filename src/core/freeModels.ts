/**
 * Kilo Gateway's anonymous tier.
 *
 * OpenKilo reaches the same gateway with `apiKey: "anonymous"` and no user key,
 * and every model id below ends in `:free`, which is how the gateway marks the
 * no-credential catalogue. The list is a fallback for the settings sheet: when
 * the provider's own `/models` endpoint answers, that response wins.
 */

export const KILO_BASE_URL = 'https://api.kilo.ai/api/v1'

/** Sent as `Authorization: Bearer anonymous` when the player has no key. */
export const ANONYMOUS_TOKEN = 'anonymous'

export interface FreeModel {
  id: string
  label: string
  note: { fa: string; en: string }
}

export const FREE_MODELS: FreeModel[] = [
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

export const DEFAULT_MODEL = FREE_MODELS[0]?.id ?? 'z-ai/glm-5:free'
