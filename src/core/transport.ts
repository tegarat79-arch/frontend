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
  request: Pick<NarrateRequest, 'system' | 'messages'>,
  config: ProviderConfig,
  options: { reasoning: boolean; scale: number },
): Record<string, unknown> {
  const maxTokens = Math.round((config.maxTokens ?? 900) * options.scale)
  return {
    model: config.model,
    temperature: config.temperature ?? 0.85,
    max_tokens: maxTokens,
    messages: [{ role: 'system', content: request.system }, ...request.messages],
    ...(options.reasoning ? {} : { reasoning: { enabled: false, effort: 'none' } }),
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
          // Kilo Gateway accepts `anonymous` for every `:free` model, which is
          // why no personal key is required to play.
          authorization: `Bearer ${config.apiKey?.trim() || ANONYMOUS_TOKEN}`,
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
 * On a static host there is no `/api` to proxy through, so "offline" used to mean
 * "nobody built a server for you" — the narrator fell back even though Kilo serves
 * its free catalogue to a browser with the anonymous token. This probes `<base>/models`
 * with the same authorization a turn would use, so the badge answers the question
 * the player is actually asking: will a turn reach the model? A CORS rejection and
 * a bad key produce different sentences, because they need different fixes.
 */
export async function probeDirect(
  config: { baseUrl: string; model?: string; apiKey?: string },
  timeoutMs = 9_000,
): Promise<{ mode: 'model' | 'offline'; provider?: string; model?: string; detail?: string }> {
  const base = config.baseUrl.trim().replace(/\/+$/, '')
  const url = /\/models$/.test(base) ? base : `${base}/models`
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${config.apiKey?.trim() || ANONYMOUS_TOKEN}` },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        mode: 'offline',
        detail: `gateway answered ${response.status} ${detail.slice(0, 160)}`.trim(),
      }
    }
    const payload = (await response.json().catch(() => ({}))) as {
      data?: CatalogueEntry[]
    }
    // Only claim a model the gateway listed a second ago.
    const model = pickModel(payload.data, config.model)
    return {
      mode: 'model',
      provider: new URL(url).host,
      ...(model ? { model } : {}),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unreachable'
    // A TypeError from fetch in a browser is almost always CORS: the gateway
    // answered, the page was not allowed to read it.
    return {
      mode: 'offline',
      detail: /failed to fetch|networkerror|load failed/i.test(message)
        ? 'the browser could not reach the gateway, or was not allowed to read it (CORS / no network) — `npm run dev` serves a proxy that avoids both'
        : message,
    }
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
