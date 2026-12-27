/**
 * Dev/preview API for the narrator.
 *
 * A Vite middleware instead of a second process: the browser only ever talks to
 * same-origin `/api/*`, so no CORS, and the provider key stays server-side.
 *
 * Configuration (`.env` or real env):
 *   RAVI_BASE_URL   default https://api.kilo.ai/api/gateway (Kilo, OpenAI-compatible)
 *   RAVI_MODEL      default nvidia/nemotron-3.5-super-vl:free
 *   RAVI_API_KEY    optional; Kilo serves anonymous free models without one
 *   RAVI_MOCK       "1" answers from server/mockNarrator.ts — screenshots and E2E only
 */

import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { mockCompletion } from './mockNarrator.ts'
import { lookUp } from './research.ts'
import {
  ANONYMOUS_TOKEN,
  DEFAULT_MODEL,
  FREE_MODELS,
  KILO_BASE_URL,
  chatEndpoint,
  modelsEndpoint,
} from '../src/core/freeModels.ts'

interface ProviderEnv {
  baseUrl: string
  model: string
  apiKey?: string
  mock: boolean
  /** `RAVI_RESEARCH=0` turns the narrator's web desk off. */
  research: boolean
}

function readDotEnv(): Record<string, string> {
  try {
    const text = readFileSync(new URL('../.env', import.meta.url), 'utf8')
    const out: Record<string, string> = {}
    for (const line of text.split('\n')) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
      if (!match?.[1]) continue
      out[match[1]] = (match[2] ?? '').replace(/^["']|["']$/g, '')
    }
    return out
  } catch {
    return {}
  }
}

function providerEnv(): ProviderEnv {
  const file = readDotEnv()
  const pick = (key: string): string | undefined => process.env[key] ?? file[key]
  const apiKey = pick('RAVI_API_KEY') ?? pick('KILO_API_KEY') ?? pick('OPENROUTER_API_KEY')
  return {
    baseUrl: pick('RAVI_BASE_URL') ?? KILO_BASE_URL,
    model: pick('RAVI_MODEL') ?? DEFAULT_MODEL,
    ...(apiKey ? { apiKey } : {}),
    mock: pick('RAVI_MOCK') === '1',
    research: pick('RAVI_RESEARCH') !== '0',
  }
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(payload)
}

async function readBody(req: IncomingMessage, limit = 512 * 1024): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string)
    size += buf.length
    if (size > limit) throw new Error('request body too large')
    chunks.push(buf)
  }
  return Buffer.concat(chunks).toString('utf8')
}

interface NarrateBody {
  system?: string
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>
  temperature?: number
  maxTokens?: number
}

async function narrate(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const env = providerEnv()

  let body: NarrateBody
  try {
    body = JSON.parse(await readBody(req)) as NarrateBody
  } catch (error) {
    json(res, 400, { error: error instanceof Error ? error.message : 'bad request' })
    return
  }
  if (!body.system || !Array.isArray(body.messages)) {
    json(res, 400, { error: 'system and messages are required' })
    return
  }

  if (env.mock) {
    // A fixture narrator, server-side: the browser has none of its own any more.
    json(res, 200, { raw: mockCompletion(body), source: 'model', model: 'mock/scripted-narrator' })
    return
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 90_000)
  try {
    const response = await fetch(chatEndpoint(env.baseUrl), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        // No key required: Kilo serves every `:free` model to `anonymous`.
        authorization: `Bearer ${env.apiKey ?? ANONYMOUS_TOKEN}`,
      },
      body: JSON.stringify({
        model: env.model,
        temperature: body.temperature ?? 0.85,
        max_tokens: body.maxTokens ?? 900,
        messages: [{ role: 'system', content: body.system }, ...body.messages],
        // Without this the gateway can spend the entire budget on private
        // reasoning and answer 200 with `content: null` — measured, not guessed.
        reasoning: { enabled: false, effort: 'none' },
      }),
    })

    const text = await response.text()
    if (!response.ok) {
      json(res, 502, {
        error: `provider ${response.status}`,
        detail: text.slice(0, 400),
        provider: env.baseUrl,
        model: env.model,
      })
      return
    }

    const payload = JSON.parse(text) as {
      choices?: Array<{ message?: { content?: string } }>
      model?: string
    }
    const raw = payload.choices?.[0]?.message?.content
    if (!raw) {
      json(res, 502, { error: 'provider returned no content' })
      return
    }
    json(res, 200, { raw, source: 'model', model: payload.model ?? env.model })
  } catch (error) {
    json(res, 502, {
      error: error instanceof Error ? error.message : 'provider unreachable',
      provider: env.baseUrl,
      model: env.model,
    })
  } finally {
    clearTimeout(timeout)
  }
}

interface Reachability {
  ok: boolean
  detail?: string
  at: number
}

let probeCache: Reachability | undefined

/** One cheap GET against the gateway's model list, cached so the UI can poll. */
async function probeProvider(env: ProviderEnv): Promise<Reachability> {
  if (probeCache && Date.now() - probeCache.at < 30_000) return probeCache
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4_000)
  try {
    const response = await fetch(modelsEndpoint(env.baseUrl), {
      signal: controller.signal,
      headers: {
        authorization: env.apiKey ? `Bearer ${env.apiKey}` : 'Bearer anonymous',
      },
    })
    probeCache = response.ok
      ? { ok: true, at: Date.now() }
      : { ok: false, detail: `models endpoint ${response.status}`, at: Date.now() }
  } catch (error) {
    probeCache = {
      ok: false,
      detail: error instanceof Error ? error.message : 'unreachable',
      at: Date.now(),
    }
  } finally {
    clearTimeout(timer)
  }
  return probeCache
}

/** Live free-model catalogue, with the known ids as a degraded fallback. */
async function catalog(env: ProviderEnv, res: ServerResponse): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5_000)
  try {
    const response = await fetch(modelsEndpoint(env.baseUrl), {
      signal: controller.signal,
      headers: { authorization: `Bearer ${env.apiKey ?? ANONYMOUS_TOKEN}` },
    })
    if (!response.ok) throw new Error(`models ${response.status}`)
    const payload = (await response.json()) as { data?: Array<{ id?: string }> }
    const ids = (payload.data ?? [])
      .map((entry) => entry.id)
      .filter((id): id is string => typeof id === 'string')
    return json(res, 200, {
      free: ids.filter((id) => id.endsWith(':free')),
      total: ids.length,
      degraded: false,
    })
  } catch (error) {
    json(res, 200, {
      free: FREE_MODELS.map((model) => model.id),
      total: 0,
      degraded: true,
      detail: error instanceof Error ? error.message : 'catalog unreachable',
    })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The narrator's research desk. Deliberately small: one short query in, at most
 * ~900 readable characters out, and `found: false` (a 200) when the web has
 * nothing better than silence. Set RAVI_RESEARCH=0 to turn it off.
 */
async function research(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (providerEnv().research === false) {
    json(res, 200, { found: false, detail: 'research disabled' })
    return
  }
  let query = ''
  try {
    const body = JSON.parse(await readBody(req, 8 * 1024)) as { query?: unknown }
    query = typeof body.query === 'string' ? body.query : ''
  } catch {
    json(res, 400, { found: false, error: 'bad request' })
    return
  }
  const note = await lookUp(query)
  if (!note) {
    json(res, 200, { found: false })
    return
  }
  json(res, 200, { found: true, ...note })
}

function handler(req: IncomingMessage, res: ServerResponse): void {
  const url = req.url ?? '/'
  if (url.startsWith('/api/health')) {
    const env = providerEnv()
    if (env.mock) {
      json(res, 200, {
        mode: 'model',
        provider: 'mock/scripted-narrator',
        model: 'mock/scripted-narrator',
        authenticated: false,
        mock: true,
        detail: 'RAVI_MOCK=1',
      })
      return
    }
    void probeProvider(env).then((probe) => {
      json(res, 200, {
        mode: probe.ok ? 'model' : 'offline',
        provider: env.baseUrl,
        model: env.model,
        authenticated: Boolean(env.apiKey),
        mock: false,
        ...(probe.detail ? { detail: probe.detail } : {}),
      })
    })
    return
  }
  if (url.startsWith('/api/models')) {
    const env = providerEnv()
    if (env.mock) {
      json(res, 200, { free: FREE_MODELS.map((model) => model.id), total: 0, degraded: true })
      return
    }
    void catalog(env, res)
    return
  }
  if (url.startsWith('/api/research') && req.method === 'POST') {
    void research(req, res)
    return
  }
  if (url.startsWith('/api/narrate') && req.method === 'POST') {
    void narrate(req, res)
    return
  }
  json(res, 404, { error: 'not found' })
}

export function raviApi(): Plugin {
  return {
    name: 'ravi-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) return handler(req, res)
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) return handler(req, res)
        next()
      })
    },
  }
}
