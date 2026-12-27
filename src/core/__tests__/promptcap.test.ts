/**
 * The free tiers are smaller than the prompt.
 *
 * Kilo's anonymous catalogue answered this build with
 * `413 PAYLOAD_TOO_LARGE — Prompt too long for the free Classic API: 16,000
 * characters max`, which the app then reported as "the narrator is not connected".
 * The narrator was connected; the request was half a megabyte of instruction for a
 * door that takes four thousand tokens.
 *
 * These tests pin the repair: the ceiling is read from the refusal, a compact prompt
 * fits it, and the same turn is sent again instead of failing.
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { freshState } from '../content.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'
import { buildSystemPrompt, capFromMessage, notePromptCap, promptReport } from '../prompt.ts'
import { openScene } from '../opening.ts'
import { runTurn } from '../turn.ts'
import type { NarratorTransport } from '../transport.ts'
import { seedState } from '../../test/fixture.ts'

const played = () => {
  const state = freshState('fa', 5)
  return applyOrigin(
    state,
    makeOrigin(
      { name: 'سارا', temperament: 'آرام', looks: 'لاغر', past: 'کارگر بارانداز', context: '' },
      5,
    ),
  )
}

const tooLarge = (chars: number) =>
  `provider rejected the request (413) {"status":413,"success":false,"error":{"code":"PAYLOAD_TOO_LARGE","message":"Prompt too long for the free Classic API: ${chars.toLocaleString('en-US')} characters max (about 4,000 tokens), counting messages and tools."}}`

describe('a ceiling quoted by the provider', () => {
  beforeEach(() => notePromptCap(undefined))

  it('is read out of the message', () => {
    expect(capFromMessage(tooLarge(16_000))).toBe(16_000)
  })

  it('turns the full prompt into one that fits', () => {
    const state = played()
    const full = promptReport(state).total
    expect(full).toBeGreaterThan(30_000)
    const compact = buildSystemPrompt(state, 'scene', undefined, '', undefined, { maxChars: 15_000 })
    expect(compact.length).toBeLessThanOrEqual(15_000)
    // Still a narrator: the contract, the language and the player's own words survive.
    expect(compact).toContain('"narration"')
    expect(compact).toContain('"cards"')
    expect(compact).toContain('سارا')
    expect(compact).toContain('فارسی')
  })

  it('opens a scene after a 413, by asking again smaller', async () => {
    const state = played()
    const sizes: number[] = []
    const transport: NarratorTransport = async (request) => {
      const size = request.system.length + request.messages.reduce((n, m) => n + m.content.length, 0)
      sizes.push(size)
      if (size > 16_000) throw new Error(tooLarge(16_000))
      return {
        source: 'model',
        raw: JSON.stringify({
          narration: 'باران روی پشتبام میآید و کسی پایین در را میبندد.',
          delta: { scene: { time: '05:40', place: { fa: 'پشتبام', en: 'the roof' }, weather: { fa: 'باران', en: 'rain' } } },
        }),
      }
    }

    const opened = await openScene(state, { transport, now: () => 1 })
    expect(opened.log).toHaveLength(1)
    expect(opened.scene.place.fa).toBe('پشتبام')
    // The first request was the long one; every request after it was built to fit —
    // including the ones the prose gate asks for when the scene is too short.
    expect(sizes[0]).toBeGreaterThan(16_000)
    expect(sizes.slice(1).every((size) => size <= 16_000)).toBe(true)
  })

  it('keeps the remembered ceiling, so the next opening does not fail first', async () => {
    notePromptCap(16_000)
    const state = played()
    const sizes: number[] = []
    const transport: NarratorTransport = async (request) => {
      sizes.push(request.system.length)
      return { source: 'model', raw: JSON.stringify({ narration: 'هوا سرد است.' }) }
    }
    await openScene(state, { transport, now: () => 2 })
    expect(sizes.every((size) => size <= 16_000)).toBe(true)
  })

  it('retries a turn the same way, and still writes no prose when both fail', async () => {
    notePromptCap(undefined)
    const state = seedState('fa', 1)
    const attempts: number[] = []
    const transport: NarratorTransport = async (request) => {
      attempts.push(request.system.length)
      throw new Error(tooLarge(9_000))
    }
    await expect(runTurn(state, 'به اطراف نگاه میکنم.', undefined, { transport })).rejects.toThrow(/413|too long/i)
    expect(attempts).toHaveLength(2)
    expect(attempts[1]).toBeLessThanOrEqual(9_000)
  })
})
