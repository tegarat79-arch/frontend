/**
 * The roads to a narrator.
 *
 * The published build has no server, so the browser talks to a provider directly —
 * which means the provider has to be *reachable from a browser*: a host that
 * answers a CORS preflight, not just curl. A gateway that is perfectly healthy and
 * refuses `Access-Control-Allow-Origin` is, from this app's point of view, a dead
 * road, and one dead road is not a reason to say "the narrator is not connected"
 * when another is open.
 *
 * So the routes are listed here, in the order they are tried, and the list is small
 * on purpose: everything speaks the OpenAI-compatible shape (`/models`,
 * `/chat/completions`), so one transport and one probe cover all of them.
 *
 * Keyless routes are first: they are the ones a player can use without signing up
 * for anything. Keyed routes are the escape hatch for a network where the keyless
 * ones are blocked, and for anyone who would rather pay for a better model.
 */

export interface ProviderRoute {
  id: string
  label: string
  baseUrl: string
  model: string
  /** Usable with no account at all. */
  keyless: boolean
  /** What this road is for, in one line, for the settings sheet. */
  note: { fa: string; en: string }
}

export const PROVIDERS: ProviderRoute[] = [
  {
    id: 'kilo',
    label: 'Kilo Gateway',
    baseUrl: 'https://api.kilo.ai/api/gateway',
    model: 'nvidia/nemotron-3.5-super-vl:free',
    keyless: true,
    note: {
      fa: 'دروازهٔ رایگانِ کیلو با مدلِ نموترون ۳٫۵ سوپر وی‌ال؛ اگر شبکه یا مرورگر جلوی این دامنه را بگیرد، این جاده بسته است.',
      en: 'Kilo’s free gateway; its Persian is clean. If the network or the browser blocks this host, the road is closed.',
    },
  },
  {
    id: 'pollinations',
    label: 'Pollinations',
    baseUrl: 'https://text.pollinations.ai/openai',
    model: 'openai-fast',
    keyless: true,
    note: {
      fa: 'بی‌کلید و روی دامنه‌ای دیگر؛ برای وقتی که کیلو از این شبکه در دسترس نیست. مدلش از کیلو ضعیف‌تر است، ولی راوی واقعی است.',
      en: 'Keyless and on a different host: for when Kilo is unreachable from this network. A weaker model than Kilo’s, but a real narrator.',
    },
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    keyless: false,
    note: {
      fa: 'با کلیدِ خودت؛ مدل‌های رایگانش زیادند و مرورگر را اجازه می‌دهد.',
      en: 'With your own key; plenty of free models, and it allows the browser.',
    },
  },
  {
    id: 'google',
    label: 'Google AI Studio',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    keyless: false,
    note: {
      fa: 'کلیدِ رایگان از AI Studio؛ فارسی‌اش خوب است و مرورگر را اجازه می‌دهد.',
      en: 'A free AI Studio key; good Persian, and it allows the browser.',
    },
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    keyless: false,
    note: {
      fa: 'کلیدِ رایگان؛ سریع است، فارسی‌اش متوسط.',
      en: 'A free key; fast, average Persian.',
    },
  },
]

export function providerById(id: string | undefined): ProviderRoute | undefined {
  return PROVIDERS.find((provider) => provider.id === id)
}

/** Which listed route a base URL belongs to, if any. */
export function providerForBase(baseUrl: string): ProviderRoute | undefined {
  const key = baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  return PROVIDERS.find((provider) => provider.baseUrl.toLowerCase() === key)
}

/**
 * The roads to try after the chosen one, in order.
 *
 * Only keyless routes join automatically: silently spending someone's key on a
 * different provider is not a fallback, it is a surprise. A keyed route is tried
 * only when the player picked it.
 */
export function fallbackRoutes(settings: { baseUrl: string; apiKey?: string }): ProviderRoute[] {
  const current = settings.baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  return PROVIDERS.filter(
    (provider) => provider.keyless && provider.baseUrl.toLowerCase() !== current,
  )
}
