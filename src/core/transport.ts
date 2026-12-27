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

import { ANONYMOUS_TOKEN, DEFAULT_MODEL, KILO_BASE_URL, chatEndpoint } from './freeModels.ts'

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
  timeoutMs = 40_000,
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

export function createDirectTransport(config: ProviderConfig): NarratorTransport {
  return async (request) => {
    const url = chatEndpoint(config.baseUrl)
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // Kilo Gateway accepts `anonymous` for every `:free` model, which is why
        // no personal key is required to play.
        authorization: `Bearer ${config.apiKey?.trim() || ANONYMOUS_TOKEN}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: config.temperature ?? 0.85,
        max_tokens: config.maxTokens ?? 900,
        messages: [{ role: 'system', content: request.system }, ...request.messages],
      }),
      signal: AbortSignal.timeout(config.timeoutMs ?? 40_000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new TransportError(
        `provider rejected the request (${response.status}) ${detail.slice(0, 240)}`,
        response.status,
      )
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      model?: string
    }
    const raw = payload.choices?.[0]?.message?.content
    if (!raw) throw new TransportError('provider returned no content')
    return { raw, source: 'model', ...(payload.model ? { model: payload.model } : {}) }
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
