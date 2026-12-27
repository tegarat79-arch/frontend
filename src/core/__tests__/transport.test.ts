/**
 * The narrator's route, tested without a network.
 *
 * The published build has no `/api` — that is the whole reason the badge used to
 * say "offline" on a host where the gateway was perfectly reachable. These tests
 * pin the three answers that matter: the gateway answered, the browser was not
 * allowed to read the answer, and the key was refused.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDirectTransport, probeDirect } from '../transport.ts'
import { capFromMessage } from '../prompt.ts'
import { defaultSettings, saveSettings } from '../persistence.ts'
import { freeCatalogueFrom, modelsEndpoint, pickModel } from '../freeModels.ts'

const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
  vi.restoreAllMocks()
  if (typeof localStorage !== 'undefined') localStorage.clear()
})

function respond(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
}

describe('probeDirect', () => {
  it('reports the model when the gateway answers', async () => {
    globalThis.fetch = respond({ data: [{ id: 'z-ai/glm-5:free' }] }) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway' })
    expect(result.mode).toBe('model')
    expect(result.model).toBe('z-ai/glm-5:free')
    expect(result.provider).toContain('kilo')
  })

  it('asks <base>/models with the anonymous token when there is no key', async () => {
    const spy = respond({ data: [] })
    globalThis.fetch = spy as unknown as typeof fetch
    await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway/', model: 'x/y:free' })
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.kilo.ai/api/gateway/models')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer anonymous')
    // An empty catalogue is not proof that a completion comes back, so the probe
    // asks the model itself once — a listed id is not a working id.
    const chat = spy.mock.calls[1] as unknown as [string, RequestInit]
    expect(chat[0]).toBe('https://api.kilo.ai/api/gateway/chat/completions')
  })

  it('keeps the narrator alive when only the catalogue is refused', async () => {
    // A host where `/models` is blocked (or retired) but completions work: the old
    // probe called that "offline" and the page showed a dead narrator.
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/models')) return new Response('nope', { status: 403 })
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
    }) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway', model: 'upstage/solar-mini-4-5-free' })
    expect(result.mode).toBe('model')
    expect(result.model).toBe('upstage/solar-mini-4-5-free')
    expect(result.steps.map((step) => step.label)).toEqual(['models', 'chat upstage/solar-mini-4-5-free'])
  })

  it('adopts another free id when the configured one has been retired', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [] }), { status: 200 })
      const body = JSON.parse(String(init?.body ?? '{}')) as { model?: string }
      if (body.model === 'gone/model:free') return new Response('model_not_found', { status: 404 })
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
    }) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway', model: 'gone/model:free' })
    expect(result.mode).toBe('model')
    expect(result.model).not.toBe('gone/model:free')
  })

  it('says CORS out loud when the browser is not allowed to read the gateway', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway' })
    expect(result.mode).toBe('offline')
    expect(result.detail).toMatch(/CORS/i)
  })

  it('reports a rejected key instead of blaming the network', async () => {
    globalThis.fetch = respond({ error: 'invalid api key' }, 401) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway', apiKey: 'bad' })
    expect(result.mode).toBe('offline')
    expect(result.detail).toContain('401')
  })
})

describe('the key is not written down unless asked', () => {
  const storage = () => {
    const map = new Map<string, string>()
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
      clear: () => map.clear(),
      key: (index: number) => [...map.keys()][index] ?? null,
      get length() {
        return map.size
      },
    }
  }

  it('leaves the key out of localStorage by default', () => {
    const store = storage()
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
    saveSettings({ ...defaultSettings, mode: 'direct', apiKey: 'sk-secret' })
    const raw = [...Array(store.length).keys()].map((index) => store.getItem(store.key(index)!)).join(' ')
    expect(raw).not.toContain('sk-secret')
    expect(raw).toContain('direct')
  })

  it('keeps it when the player ticks the box', () => {
    const store = storage()
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
    saveSettings({ ...defaultSettings, mode: 'direct', apiKey: 'sk-secret', rememberKey: true })
    const raw = [...Array(store.length).keys()].map((index) => store.getItem(store.key(index)!)).join(' ')
    expect(raw).toContain('sk-secret')
  })
})

describe('pickModel', () => {
  const catalogue = [
    { id: 'kilo-auto/free', isFree: true },
    { id: 'upstage/solar-mini-4-5-free', isFree: true },
    { id: 'anthropic/claude-opus-5.6', isFree: false },
  ]

  it('keeps the configured model only when the gateway still lists it', () => {
    expect(pickModel(catalogue, 'upstage/solar-mini-4-5-free')).toBe('upstage/solar-mini-4-5-free')
    expect(pickModel(catalogue, 'z-ai/glm-5:free')).toBe('upstage/solar-mini-4-5-free')
  })

  it('uses the id the player typed, as long as the gateway lists it', () => {
    // The field in Settings is a promise: an id the player wrote is not quietly
    // replaced by the default. A retired id is a different thing — it is not in the
    // catalogue, and the next known model takes over.
    const live = [
      { id: 'upstage/solar-mini-4-5-free', isFree: true },
      { id: 'someone/experimental-7b:free', isFree: true },
    ]
    expect(pickModel(live, 'someone/experimental-7b:free')).toBe('someone/experimental-7b:free')
    expect(pickModel(live, 'nvidia/nemotron-3.5-super-vl:free')).toBe('upstage/solar-mini-4-5-free')
    expect(pickModel(live, 'gone/retired-model:free')).toBe('upstage/solar-mini-4-5-free')
  })

  it('prefers a concrete free model over the auto-router', () => {
    expect(pickModel(catalogue)).toBe('upstage/solar-mini-4-5-free')
  })

  it('falls back to the auto-router, then to whatever is listed', () => {
    expect(pickModel([{ id: 'kilo-auto/free', isFree: true }])).toBe('kilo-auto/free')
    expect(pickModel([{ id: 'some/paid-model', isFree: false }])).toBe('some/paid-model')
    expect(pickModel(undefined)).toBeUndefined()
    expect(pickModel([{}, { id: '' }])).toBeUndefined()
  })

  it('never reports a model the catalogue did not contain', async () => {
    globalThis.fetch = respond({ data: [{ id: 'upstage/solar-mini-4-5-free', isFree: true }] }) as unknown as typeof fetch
    const result = await probeDirect({ baseUrl: 'https://api.kilo.ai/api/gateway' })
    expect(result.mode).toBe('model')
    expect(result.model).toBe('upstage/solar-mini-4-5-free')
  })
})

describe('createDirectTransport', () => {
  const request = {
    lang: 'fa' as const,
    system: 'تو راوی هستی.',
    messages: [{ role: 'user' as const, content: 'بازیکن در را باز می‌کند.' }],
  }
  const config = { baseUrl: 'https://api.kilo.ai/api/gateway', model: 'nvidia/nemotron-3.5-super-vl:free' }

  it('asks with reasoning off, so the budget goes to prose', async () => {
    const spy = respond({ choices: [{ message: { content: 'در باز می‌شود.' } }] })
    globalThis.fetch = spy as unknown as typeof fetch
    const transport = createDirectTransport(config)
    await transport(request)
    const body = JSON.parse((spy.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.reasoning).toEqual({ enabled: false, effort: 'none' })
    expect(body.max_tokens).toBe(1_600)
    expect(spy.mock.calls.length).toBe(1)
  })

  it('retries without the parameter when a provider refuses it', async () => {
    const spy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unsupported parameter: reasoning' }), { status: 400 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ message: { content: 'سرد است.' } }] }), { status: 200 }),
      )
    globalThis.fetch = spy as unknown as typeof fetch
    const transport = createDirectTransport(config)
    const answer = await transport(request)
    expect(answer.raw).toBe('سرد است.')
    const second = JSON.parse((spy.mock.calls[1] as unknown as [string, RequestInit])[1].body as string)
    expect(second.reasoning).toBeUndefined()
  })

  it('does not pretend an empty 200 is a narration', async () => {
    // The measured failure: 200, finish_reason "length", content null.
    const spy = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'length', message: { content: null, reasoning: 'فکر کردن…' } }],
        }),
        { status: 200 },
      ),
    )
    globalThis.fetch = spy as unknown as typeof fetch
    const transport = createDirectTransport(config)
    await expect(transport(request)).rejects.toThrow(/no prose/i)
    // Two attempts: the second with double the budget.
    expect(spy.mock.calls.length).toBe(2)
    const second = JSON.parse((spy.mock.calls[1] as unknown as [string, RequestInit])[1].body as string)
    expect(second.max_tokens).toBe(3_200)
  })

  it('keeps the prose from a retry that did fit', async () => {
    const spy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '' } }] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ model: 'upstage/x', choices: [{ message: { content: 'بوی آمونیاک.' } }] }), {
          status: 200,
        }),
      )
    globalThis.fetch = spy as unknown as typeof fetch
    const answer = await createDirectTransport(config)(request)
    expect(answer).toEqual({ raw: 'بوی آمونیاک.', source: 'model', model: 'upstage/x' })
  })
})

describe('the live catalogue', () => {
  it('recognises the three ways the gateway marks a free model', () => {
    expect(
      freeCatalogueFrom([
        { id: 'upstage/solar-mini-4-5-free', isFree: true },
        { id: 'some/model:free' },
        { id: 'paid/model-4-5', isFree: false },
        { id: 'another/model-free' },
        {},
      ]),
    ).toEqual(['upstage/solar-mini-4-5-free', 'some/model:free', 'another/model-free'])
  })

  it('builds /models from a base URL that already carries a suffix', () => {
    expect(modelsEndpoint('https://api.kilo.ai/api/gateway/')).toBe('https://api.kilo.ai/api/gateway/models')
    expect(modelsEndpoint('https://api.kilo.ai/api/gateway/chat/completions')).toBe(
      'https://api.kilo.ai/api/gateway/models',
    )
  })

  it('would pick the model this build ships as the narrator', () => {
    // The catalogue as the gateway listed it on 2026-12-26, abridged.
    const live = [
      { id: 'nvidia/nemotron-3.5-super-vl:free', isFree: true },
      { id: 'upstage/solar-mini-4-5-free', isFree: true },
      { id: 'kilo-auto/free', isFree: true },
      { id: 'anthropic/claude-opus-5.6', isFree: false },
    ]
    expect(pickModel(live)).toBe('nvidia/nemotron-3.5-super-vl:free')
    // A remembered id that has since been retired must not survive the probe.
    expect(pickModel(live, 'google/gemma-3-27b-it:free')).toBe('nvidia/nemotron-3.5-super-vl:free')
    // A router the player asked for by name is the player's call, caveat and all.
    expect(pickModel(live, 'kilo-auto/free')).toBe('kilo-auto/free')
  })

  it('falls back to the next known model when the default has vanished', () => {
    expect(pickModel([{ id: 'upstage/solar-mini-4-5-free', isFree: true }])).toBe(
      'upstage/solar-mini-4-5-free',
    )
  })
})

describe('a provider with a smaller prompt budget', () => {
  it('reads the ceiling out of the refusal', () => {
    expect(
      capFromMessage(
        'provider rejected the request (413) {"status":413,"success":false,"error":{"code":"PAYLOAD_TOO_LARGE","message":"Prompt too long for the free Classic API: 16,000 characters max (about 4,000 tokens), counting messages and tools."}}',
      ),
    ).toBe(16_000)
    expect(capFromMessage('model not found')).toBeUndefined()
  })

  it('prefers a concrete free model over the auto router when nobody has chosen', () => {
    const catalogue = [{ id: 'kilo-auto/free', isFree: true }, { id: 'upstage/solar-mini-4-5-free', isFree: true }]
    expect(pickModel(catalogue)).toBe('upstage/solar-mini-4-5-free')
    // And there is nothing else to pick from: the router is better than nothing.
    expect(pickModel([{ id: 'kilo-auto/free', isFree: true }])).toBe('kilo-auto/free')
  })
})
