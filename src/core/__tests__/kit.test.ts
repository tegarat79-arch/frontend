import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import {
  GEAR,
  describeItem,
  inspectItem,
  inspectionTarget,
  wearBand,
  weatherWear,
} from '../kit.ts'
import type { Item } from '../types.ts'

const rifle = (state = seedState('fa', 7)) => state.inventory.find((item) => item.id === 'g3')!

describe('gear knowledge', () => {
  it('starts the rifle unchecked, and says so instead of guessing', () => {
    const state = seedState('fa', 7)
    const item = rifle(state)
    const described = describeItem(item, 'fa')
    expect(item.seen).toBeUndefined()
    expect(described.known).toBe(false)
    expect(described.band).toBeUndefined()
    // No number is allowed anywhere the player can see.
    expect(described.headline).not.toMatch(/\d/)
  })

  it('never renders a wear figure for any catalogue item in any band', () => {
    for (const lang of ['fa', 'en'] as const) {
      for (const model of Object.keys(GEAR)) {
        for (const wear of [0, 25, 55, 90]) {
          const item: Item = {
            id: 'x',
            name: { fa: 'چیز', en: 'thing' },
            qty: 1,
            category: 'weapon',
            model,
            wear,
            seen: { wear, day: 1, time: '03:00' },
          }
          const described = describeItem(item, lang)
          expect(`${described.headline} ${described.detail ?? ''}`).not.toMatch(/\d+\s*(%|\/|از)/)
        }
      }
    }
  })

  it('lets weather do its work without telling anyone', () => {
    const state = seedState('fa', 7)
    const cold = { ...state, scene: { ...state.scene, weather: { fa: 'برف', en: 'Snow' } } }
    const after = weatherWear(cold, 240)
    const before = rifle(state)
    const worn = after.find((item) => item.id === 'g3')!
    expect(worn.wear!).toBeGreaterThan(before.wear!)
    // Knowledge did not change: the player still has not looked.
    expect(worn.seen).toBeUndefined()
    expect(describeItem(worn, 'fa').known).toBe(false)
  })

  it('answers an inspection with a hidden fault, and only then is it knowledge', () => {
    const state = seedState('fa', 7)
    const item: Item = { ...rifle(state), wear: 62 }
    const found = inspectItem(item, state)
    expect(found.wasHidden).toBe(true)
    expect(found.finding.fa).toContain('گلنگدن')
    expect(found.item.seen?.wear).toBe(62)
    expect(describeItem(found.item, 'fa').known).toBe(true)
    expect(describeItem(found.item, 'fa').band).toBe('failing')
  })

  it('reads inspection intent, including “check the weapon” without naming it', () => {
    const state = seedState('fa', 7)
    expect(inspectionTarget('می‌خواهم تفنگ ژ۳ را باز کنم و ببینم چه وضعی دارد.', state.inventory, 'fa')?.id).toBe('g3')
    expect(inspectionTarget('سلاح را چک می‌کنم.', state.inventory, 'fa')?.id).toBe('g3')
    expect(inspectionTarget('می‌روم به سمت بازار.', state.inventory, 'fa')).toBeUndefined()
    expect(inspectionTarget('I strip the G3 rifle and check it.', state.inventory, 'en')?.id).toBe('g3')
  })

  it('gives every catalogue entry the real trade-offs, not flavour text', () => {
    // A G3 is a 7.62×51 rifle with a 20-round magazine and real mass.
    expect(GEAR.g3!.behaviour.fa).toContain('۷.۶۲×۵۱')
    expect(GEAR.g3!.behaviour.fa).toContain('بیست')
    expect(GEAR.g3!.failure.fa).toContain('گلنگدن')
    expect(GEAR.g3!.coldSensitive).toBe(true)
    // The Makarov's weakness is its stopping power, not a made-up stat.
    expect(GEAR.makarov!.behaviour.en.toLowerCase()).toContain('short')
    for (const model of Object.values(GEAR)) {
      expect(model.behaviour.fa.length).toBeGreaterThan(40)
      expect(model.behaviour.en.length).toBeGreaterThan(40)
    }
  })

  it('bands wear monotonically so the prose and the simulation agree', () => {
    expect(wearBand(0)).toBe('sound')
    expect(wearBand(30)).toBe('worn')
    expect(wearBand(60)).toBe('failing')
    expect(wearBand(95)).toBe('broken')
  })
})
