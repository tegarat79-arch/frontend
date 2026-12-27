/**
 * A narrator that answers in English, in four scripts, in ninety words of nothing,
 * or in the same sentence three times, has not answered. These are the measurements
 * that let the app ask again instead of showing it.
 */

import { describe, expect, it } from 'vitest'
import { checkProse, qualityDirective } from '../quality.ts'
import { seedState } from '../../test/fixture.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'
import { freshState } from '../content.ts'
import { openScene } from '../opening.ts'
import type { NarratorTransport } from '../transport.ts'

const persianScene = (extra = '') =>
  'بوی گازوئیل اول می‌آید و بعد صدای خِر خِر فلزی از انتهای سالن. چراغِ بالای در، ' +
  'نورش را روی کاشی‌های شکسته می‌ریزد و سایهٔ تو را دو برابر می‌کند. دستِ راستت به قابِ ' +
  'در می‌خورد؛ سرد است و نمناک، و لای انگشت‌هایت گردِ آهن می‌ماند. کسی در راهرو نیست، ' +
  'ولی از اتاقِ آخر صدای جابه‌جا شدنِ یک صندلی می‌آید، و بعد صدای نفسی که نگه داشته ' +
  'شده. سالن باریک است و سقفش کوتاه؛ هر قدم روی کفِ سیمانی می‌پیچد و برمی‌گردد. ' +
  'پشتِ سرت، درِ آهنی با بادِ کم می‌لرزد. نفرِ آن طرف دیوار می‌داند که رسیده‌ای، و به ' +
  'همین دلیل هیچ‌کس چیزی نمی‌گوید.' +
  extra

const study = () => applyOrigin(
  freshState('fa', 5),
  makeOrigin({ name: 'سارا', temperament: 'آرام', looks: 'لاغر', past: 'کارگر بارانداز', context: '' }, 5),
)

describe('checkProse', () => {
  const floor = { minWords: 50 }

  it('accepts a scene that is a scene', () => {
    const text = persianScene()
    expect(checkProse(text, text, 'fa', floor)).toMatchObject({ ok: true })
  })

  it('refuses a reply that came back in English', () => {
    const text = 'The lobby smells of diesel and the metal door hums at the end of the hall.'
    expect(checkProse(text, text, 'fa', floor).fault).toBe('language')
  })

  it('refuses a reply that was mostly foreign letters', () => {
    const raw = 'در باز می‌شود. ' + 'The hall is narrow and the ceiling low. '.repeat(6)
    const repaired = 'در باز می‌شود.'
    const quality = checkProse(raw, repaired, 'fa', { minWords: 2 })
    expect(quality.ok).toBe(false)
    expect(quality.cut).toBeGreaterThan(0.18)
  })

  it('refuses ninety words of nothing, and a loop', () => {
    expect(checkProse('در باز شد.', 'در باز شد.', 'fa', floor).fault).toBe('length')
    const loop = Array.from({ length: 8 }, () => 'باد می‌آید و باد می‌رود و باد می‌ماند.').join(' ')
    expect(checkProse(loop, loop, 'fa', floor).fault).toBe('loop')
  })

  it('says what was wrong, per fault', () => {
    expect(qualityDirective('language', 'fa')).toContain('Persian')
    expect(qualityDirective('length', 'fa')).toContain('180')
    expect(qualityDirective('script', 'fa')).toContain('Persian letters only')
    expect(qualityDirective('loop', 'fa')).toContain('repeated')
  })
})

describe('the second ask', () => {
  it('asks again when the first answer was English, and keeps the Persian one', async () => {
    const systems: string[] = []
    let call = 0
    const transport: NarratorTransport = async (request) => {
      systems.push(request.system)
      call += 1
      return call === 1
        ? { raw: JSON.stringify({ narration: 'The door opens and cold air comes in.' }), source: 'model' }
        : { raw: JSON.stringify({ narration: persianScene() }), source: 'model' }
    }
    const opened = await openScene(study(), { transport, now: () => 3 })
    expect(opened.log[0]?.text.fa).toBe(persianScene())
    expect(systems[1]).toContain('CORRECTION')
    expect(systems[1]).toContain('Persian')
  })

  it('takes a second opinion when the first model will not stay in Persian', async () => {
    const asked: Array<string | undefined> = []
    const transport: NarratorTransport = async (request) => {
      asked.push(request.model)
      if (request.model) return { raw: JSON.stringify({ narration: persianScene() }), source: 'model' }
      return { raw: JSON.stringify({ narration: 'The door opens and the hall is cold.' }), source: 'model' }
    }
    const opened = await openScene(study(), {
      transport,
      now: () => 4,
      fallbackModel: 'upstage/solar-mini-4-5-free',
    })
    expect(opened.log[0]?.text.fa).toBe(persianScene())
    expect(asked).toContain('upstage/solar-mini-4-5-free')
  })

  it('refuses to show English when no model will answer in Persian', async () => {
    const transport: NarratorTransport = async () => ({
      raw: JSON.stringify({ narration: 'The door opens and the hall is cold.' }),
      source: 'model',
    })
    const state = seedState('fa', 7)
    await expect(openScene(state, { transport, now: () => 5 })).rejects.toThrow(/another language/)
  })

  it('asks for a longer scene, and says so in the correction', async () => {
    const systems: string[] = []
    let call = 0
    const transport: NarratorTransport = async (request) => {
      systems.push(request.system)
      call += 1
      return call === 1
        ? { raw: JSON.stringify({ narration: 'در باز می‌شود.' }), source: 'model' }
        : { raw: JSON.stringify({ narration: persianScene() }), source: 'model' }
    }
    await openScene(study(), { transport, now: () => 6 })
    expect(systems[1]).toContain('180')
  })
})

describe('the prose measured against itself', () => {
  it('does not count the delta as prose that was cut', () => {
    // The failure this pins: `cut` compared the narration with the whole JSON reply,
    // so every healthy turn with a delta looked like two-thirds foreign letters.
    const prose = persianScene()
    const raw = JSON.stringify({
      narration: prose,
      delta: {
        scene: { place: { fa: 'سالن', en: 'hall' }, weather: { fa: 'باران', en: 'rain' } },
        cards: ['الف', 'ب', 'ج'].map((text) => ({ text: { fa: text, en: text }, risk: 'low' })),
      },
    })
    expect(raw.length).toBeGreaterThan(prose.length * 1.2)
    const quality = checkProse(prose, prose, 'fa', { minWords: 50 })
    expect(quality.ok).toBe(true)
    expect(quality.cut).toBe(0)
  })
})

describe('an English field in a Persian scene', () => {
  it('is dropped, not translated and not shown', async () => {
    const { applyDelta } = await import('../engine.ts')
    const state = seedState('fa', 21)
    const before = state.scene.weather?.fa
    const next = applyDelta(state, {
      scene: { weather: { fa: 'Clear', en: 'Clear' }, place: { fa: 'the roof', en: 'the roof' } },
    } as never)
    expect(next.scene.weather?.fa).toBe(before)
    expect(next.scene.place.fa).toBe(state.scene.place.fa)
  })
})
