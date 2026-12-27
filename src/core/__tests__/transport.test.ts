/**
 * The narrator's route, tested without a network.
 *
 * The published build has no `/api` — that is the whole reason the badge used to
 * say "offline" on a host where the gateway was perfectly reachable. These tests
 * pin the three answers that matter: the gateway answered, the browser was not
 * allowed to read the answer, and the key was refused.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { probeDirect } from '../transport.ts'
import { defaultSettings, saveSettings } from '../persistence.ts'
import { pickModel } from '../freeModels.ts'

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
    expect(spy.mock.calls.length).toBe(1)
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
