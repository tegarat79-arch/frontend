/**
 * Model transport.
 *
 * Two implementations, on purpose:
 *  - `proxyTransport` posts to our own `/api/narrate`, so the provider key never
 *    enters the browser and CORS is not the browser's problem. This is what the
 *    dev server and the future dsh host plugin use.
 *  - `directTransport` talks to any OpenAI-compatible endpoint from the browser
 *    for users who want to bring their own gateway and know about CORS.
 */

import type { ResearchNote } from './types.ts'

export interface NarrateRequest {
  system: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  lang: 'fa' | 'en'
  /**
   * Narrows this one call to a model, for the second opinion after a reply that was
   * measurably broken. Direct mode honours it; the proxy owns its own model.
   */
  model?: string
  temperature?: number
  maxTokens?: number
  /** Ceiling on one completion, so a stalled provider cannot freeze the game. */
  timeoutMs?: number
}

export interface NarrateResponse {
  raw: string
  source: 'model'
  model?: string
}

export type NarratorTransport = (request: NarrateRequest) => Promise<NarrateResponse>

export interface ProviderConfig {
  baseUrl: string
  model: string
  apiKey?: string
  temperature?: number
  maxTokens?: number
  /** Ceiling on one completion, so a stalled provider cannot freeze the game. */
  timeoutMs?: number
}

import {
  ANONYMOUS_TOKEN,
  type CatalogueEntry,
  DEFAULT_MODEL,
  FREE_MODELS,
  KILO_BASE_URL,
  chatEndpoint,
  pickModel,
} from './freeModels.ts'

export class TransportError extends Error {
  readonly status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'TransportError'
    this.status = status
  }
}

export { KILO_BASE_URL }
export const KILO_DEFAULT_MODEL = DEFAULT_MODEL

export function createProxyTransport(
  endpoint = '/api/narrate',
  /** A hung gateway must not hang the game: past this, the offline narrator takes over. */
  timeoutMs = 55_000,
): NarratorTransport {
  return async (request) => {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      throw new TransportError(
        error instanceof Error && error.name === 'TimeoutError'
          ? `narrator did not answer in ${Math.round(timeoutMs / 1000)}s`
          : error instanceof Error
            ? error.message
            : 'narrator unreachable',
      )
    }
    const payload = (await response.json().catch(() => ({}))) as {
      raw?: string
      error?: string
      model?: string
      source?: string
    }
    if (!response.ok || !payload.raw) {
      throw new TransportError(
        payload.error ?? `narrator request failed (${response.status})`,
        response.status,
      )
    }
    return { raw: payload.raw, source: 'model', ...(payload.model ? { model: payload.model } : {}) }
  }
}

/**
 * The request body for one narration attempt.
 *
 * `reasoning: {enabled:false}` is not decoration. Measured against the live
 * gateway, `nvidia/nemotron-3.5-super-vl:free` spent the *whole* 220-token budget
 * on its private reasoning and answered `finish_reason: "length"` with
 * `content: null` — a working model, a successful HTTP 200, and nothing for the
 * player to read. With reasoning turned off, the same prompt returned prose in
 * 3.5 s. Prose is what a narrator is for; the thinking was never the product.
 */
function chatBody(
  request: Pick<NarrateRequest, 'system' | 'messages' | 'model' | 'maxTokens'>,
  config: ProviderConfig,
  options: { reasoning: boolean; scale: number },
): Record<string, unknown> {
  const maxTokens = Math.round((request.maxTokens ?? config.maxTokens ?? 1_600) * options.scale)
  const host = (() => {
    try {
      return new URL(config.baseUrl).hostname
    } catch {
      return ''
    }
  })()
  const reasoningOk = /kilo\.ai|openrouter\.ai/.test(host)
  return {
    model: request.model ?? config.model,
    temperature: config.temperature ?? 0.85,
    max_tokens: maxTokens,
    messages: [{ role: 'system', content: request.system }, ...request.messages],
    // `reasoning` is a Kilo/OpenRouter extension; other OpenAI-compatible hosts
    // answer 400 "unknown parameter" and the turn dies for a field it never needed.
    ...(reasoningOk && !options.reasoning ? { reasoning: { enabled: false, effort: 'none' } } : {}),
  }
}

export function createDirectTransport(config: ProviderConfig): NarratorTransport {
  return async (request) => {
    const url = chatEndpoint(config.baseUrl)
    const signal = () => AbortSignal.timeout(config.timeoutMs ?? 55_000)
    const send = (options: { reasoning: boolean; scale: number }) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Kilo takes `anonymous` for every `:free` model; a keyless host like
          // Pollinations wants no Authorization at all and can 401 on a made-up one.
          ...(config.apiKey?.trim() || /kilo\.ai/.test(config.baseUrl)
            ? { authorization: `Bearer ${config.apiKey?.trim() || ANONYMOUS_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(chatBody(request, config, options)),
        // A scene is long and prose is slow: cutting at 40 s turned working
        // turns into offline ones, so the gateway gets the room it uses.
        signal: signal(),
      })

    // Attempt 1: no reasoning, the configured budget. Attempt 2: a provider that
    // does not accept the parameter at all. Attempt 3: twice the budget, for a
    // model that reasons regardless of being told not to.
    let response = await send({ reasoning: false, scale: 1 })
    if (!response.ok && (response.status === 400 || response.status === 422)) {
      const detail = await response.clone().text().catch(() => '')
      if (/reasoning|unsupported|unknown|unrecognized/i.test(detail)) {
        response = await send({ reasoning: true, scale: 1 })
      }
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new TransportError(
        `provider rejected the request (${response.status}) ${detail.slice(0, 240)}`,
        response.status,
      )
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string | null; reasoning?: string | null }
        finish_reason?: string
      }>
      model?: string
    }
    const choice = payload.choices?.[0]
    const raw = choice?.message?.content?.trim()
    // `length` means the answer was cut mid-sentence — mid-JSON, for a narrator that
    // answers in the contract's shape. One retry with room, then take the longer text.
    if (raw && choice?.finish_reason === 'length') {
      const retry = await send({ reasoning: false, scale: 2 })
      if (retry.ok) {
        const again = (await retry.json()) as {
          choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>
          model?: string
        }
        const second = again.choices?.[0]?.message?.content?.trim()
        if (second && second.length > raw.length) {
          return { raw: second, source: 'model', ...(again.model ? { model: again.model } : {}) }
        }
      }
      return { raw, source: 'model', ...(payload.model ? { model: payload.model } : {}) }
    }
    if (raw) return { raw, source: 'model', ...(payload.model ? { model: payload.model } : {}) }

    // 200 with an empty message: the budget went to reasoning. Ask once more with
    // double the room before calling it a failure.
    if (choice?.finish_reason === 'length' || choice?.message?.reasoning) {
      const retry = await send({ reasoning: true, scale: 2 })
      if (retry.ok) {
        const again = (await retry.json()) as {
          choices?: Array<{ message?: { content?: string | null } }>
          model?: string
        }
        const second = again.choices?.[0]?.message?.content?.trim()
        if (second) return { raw: second, source: 'model', ...(again.model ? { model: again.model } : {}) }
      }
    }
    throw new TransportError(
      'the model answered but sent no prose — it used the whole budget on reasoning',
    )
  }
}

/**
 * The narrator's research desk, over the same origin as the narrator.
 *
 * It returns `undefined` for every failure — no network, no route, no answer —
 * because a missing lookup is not a missing turn: the scene was already written
 * without it.
 */
export async function lookupViaProxy(query: string, endpoint = '/api/research'): Promise<ResearchNote | undefined> {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    })
    if (!response.ok) return undefined
    const payload = (await response.json()) as Partial<ResearchNote> & { found?: boolean }
    if (!payload.found || typeof payload.answer !== 'string' || !payload.answer.trim()) return undefined
    return {
      query: typeof payload.query === 'string' && payload.query ? payload.query : query,
      answer: payload.answer,
      sources: Array.isArray(payload.sources) ? payload.sources.filter((url) => typeof url === 'string') : [],
      at: typeof payload.at === 'number' ? payload.at : Date.now(),
    }
  } catch {
    return undefined
  }
}

/**
 * Can the browser reach the gateway directly?
 *
 * On a static host (Pages, a CDN, file://) there is no `/api` to proxy through, so
 * the published build has to talk to the provider itself. Two different questions
 * live here, and confusing them is what made the badge lie:
 *
 *  · is the *catalogue* readable? — `<base>/models` with the same Authorization a
 *    turn would send;
 *  · will a *completion* come back? — a tiny chat request.
 *
 * A gateway can answer one and refuse the other (a blocked `/models`, a retired
 * model id), so a failed catalogue is no longer the end of the probe: the chat
 * route is tried next, and if the model id is the problem the known free ids are
 * tried in parallel and the first one that answers is adopted.
 */

export interface ProbeStep {
  label: string
  ok: boolean
  detail?: string
}

export interface ProbeResult {
  mode: 'model' | 'offline'
  provider?: string
  model?: string
  /** The route that answered — persisted, so the next turn does not re-discover it. */
  baseUrl?: string
  detail?: string
  /** What was tried, in order: the notice quotes it, so a failure is specific. */
  steps: ProbeStep[]
}

/** One road to try: an OpenAI-compatible base and the model to ask it for. */
export interface ProbeRoute {
  baseUrl: string
  model?: string
}

const NETWORK = /failed to fetch|networkerror|load failed|timed? ?out|aborted/i

/** A completion so small that only "is this route alive" can be read from it. */
async function chatProbe(
  base: string,
  apiKey: string | undefined,
  model: string,
  timeoutMs: number,
): Promise<{ ok: boolean; detail?: string; status?: number }> {
  try {
    const response = await fetch(chatEndpoint(base), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(apiKey?.trim() || /kilo\.ai/.test(base)
          ? { authorization: `Bearer ${apiKey?.trim() || ANONYMOUS_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 8,
        ...(/kilo\.ai|openrouter\.ai/.test(base) ? { reasoning: { enabled: false } } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.ok) return { ok: true }
    const detail = await response.text().catch(() => '')
    return {
      ok: false,
      status: response.status,
      detail: `chat ${response.status} ${detail.slice(0, 120)}`.trim(),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unreachable'
    return {
      ok: false,
      detail: /failed to fetch|networkerror|load failed/i.test(message)
        ? 'the browser could not reach the gateway (network or CORS)'
        : message,
    }
  }
}

export async function probeDirect(
  config: { baseUrl: string; model?: string; apiKey?: string },
  timeoutMs = 9_000,
  /** Other roads to try if this one is closed — keyless ones only, by policy. */
  fallbacks: ProbeRoute[] = [],
): Promise<ProbeResult> {
  const first = await probeRoute(config, timeoutMs)
  if (first.mode === 'model' || !fallbacks.length) return first

  // A closed road is not a verdict on the browser: try the other keyless hosts
  // before telling the player there is no narrator.
  const steps = [...first.steps]
  const notes: string[] = []
  for (const route of fallbacks) {
    const attempt = await probeRoute({ ...config, baseUrl: route.baseUrl, model: route.model ?? config.model }, timeoutMs)
    steps.push(
      ...attempt.steps.map((step) => ({ ...step, label: `${route.baseUrl.replace(/^https?:\/\//, '')} ${step.label}` })),
    )
    if (attempt.mode === 'model') {
      return { ...attempt, steps, detail: undefined }
    }
    notes.push(`${route.baseUrl.replace(/^https?:\/\//, '')}: ${attempt.detail ?? 'no answer'}`)
  }
  return { ...first, steps, detail: [first.detail, ...notes].filter(Boolean).join(' · ') }
}

/** One road, asked properly: catalogue, then a real completion, then known ids. */
async function probeRoute(
  config: { baseUrl: string; model?: string; apiKey?: string },
  timeoutMs: number,
): Promise<ProbeResult> {
  const base = config.baseUrl.trim().replace(/\/+$/, '')
  const modelsUrl = /\/models$/.test(base) ? base : `${base}/models`
  const host = (() => {
    try {
      return new URL(base).host
    } catch {
      return base
    }
  })()
  const steps: ProbeStep[] = []
  const configured = config.model?.trim() || DEFAULT_MODEL

  // 1. The catalogue. Cheap, and it is also where a better model id comes from.
  let catalogue: CatalogueEntry[] | undefined
  try {
    const response = await fetch(modelsUrl, {
      method: 'GET',
      headers: config.apiKey?.trim() || /kilo\.ai/.test(base)
        ? { authorization: `Bearer ${config.apiKey?.trim() || ANONYMOUS_TOKEN}` }
        : {},
      signal: AbortSignal.timeout(Math.min(timeoutMs, 6_000)),
    })
    if (response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { data?: CatalogueEntry[] }
      catalogue = Array.isArray(payload.data) ? payload.data : []
      steps.push({ label: 'models', ok: true, detail: `${catalogue.length} listed` })
    } else {
      const detail = await response.text().catch(() => '')
      steps.push({
        label: 'models',
        ok: false,
        detail: `models ${response.status} ${detail.slice(0, 100)}`.trim(),
      })
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unreachable'
    const detail = NETWORK.test(message)
      ? 'the browser could not reach the gateway (network or CORS)'
      : message
    steps.push({ label: 'models', ok: false, detail })
    // A network/CORS refusal will refuse the chat route too; do not spend the boot
    // budget proving it twice.
    if (!/could not reach/.test(detail)) {
      const chat = await chatProbe(base, config.apiKey, configured, timeoutMs)
      steps.push({ label: `chat ${configured}`, ok: chat.ok, ...(chat.detail ? { detail: chat.detail } : {}) })
      if (chat.ok) return { mode: 'model', provider: host, model: configured, baseUrl: base, steps }
    }
    return { mode: 'offline', baseUrl: base, detail: `${host}: ${detail}`, steps }
  }

  if (catalogue) {
    const picked = pickModel(catalogue, configured)
    if (picked) {
      // The catalogue answered; a completion is still worth one small request when
      // the id did not come from the gateway itself, because "listed" is not "works".
      return { mode: 'model', provider: host, model: picked, baseUrl: base, steps }
    }
  }

  // 2. The catalogue did not name a usable model. Ask the model itself.
  const chat = await chatProbe(base, config.apiKey, configured, timeoutMs)
  steps.push({ label: `chat ${configured}`, ok: chat.ok, ...(chat.detail ? { detail: chat.detail } : {}) })
  if (chat.ok) return { mode: 'model', provider: host, model: configured, baseUrl: base, steps }

  // 3. A retired or refused model id is the most common cause. Try the known free
  //    ids at once and keep the first that answers.
  const candidates = FREE_MODELS.map((model) => model.id).filter((id) => id !== configured).slice(0, 3)
  const raced = await Promise.all(
    candidates.map(async (id) => ({ id, result: await chatProbe(base, config.apiKey, id, timeoutMs) })),
  )
  for (const attempt of raced) {
    steps.push({ label: `chat ${attempt.id}`, ok: attempt.result.ok, ...(attempt.result.detail ? { detail: attempt.result.detail } : {}) })
  }
  const alive = raced.find((attempt) => attempt.result.ok)
  if (alive) return { mode: 'model', provider: host, model: alive.id, baseUrl: base, steps }

  const firstFailure = steps.find((step) => !step.ok)
  return {
    mode: 'offline',
    baseUrl: base,
    detail: `${host}: ${firstFailure?.detail ?? 'no model answered'}`,
    steps,
  }
}

/** Health probe used by the badge in the UI. */
export async function probeNarrator(endpoint = '/api/health'): Promise<{
  mode: 'model' | 'offline'
  provider?: string
  model?: string
  detail?: string
}> {
  try {
    const response = await fetch(endpoint)
    if (!response.ok) return { mode: 'offline', detail: `health ${response.status}` }
    return (await response.json()) as { mode: 'model' | 'offline'; provider?: string; model?: string }
  } catch (error) {
    return { mode: 'offline', detail: error instanceof Error ? error.message : 'unreachable' }
  }
}
