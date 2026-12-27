import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import {
  describeItem,
  inspectItem,
  inspectionTarget,
  wearBand,
  weatherWear,
} from '../kit.ts'
import type { Item } from '../types.ts'
import * as kit from '../kit.ts'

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

  it('never renders a wear figure, in any band, for anything', () => {
    for (const lang of ['fa', 'en'] as const) {
      for (const category of ['weapon', 'tool', 'food', 'med', 'misc'] as const) {
        for (const wear of [0, 25, 55, 90]) {
          const item: Item = {
            id: 'x',
            name: { fa: 'چیز', en: 'thing' },
            qty: 1,
            category,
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

  it('answers an inspection with what the object is like, and only then is it knowledge', () => {
    const state = seedState('fa', 7)
    const item: Item = { ...rifle(state), wear: 62 }
    const found = inspectItem(item, state)
    // Nothing is hidden behind a catalogue: the wear band is the finding, stated.
    expect(found.wasHidden).toBe(false)
    expect(found.finding.fa).toBeTruthy()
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

  it('ships no catalogue: an object is only the note the narrator gave it', () => {
    // The build knows the mechanics of wear and nothing about the things themselves.
    expect('GEAR' in kit).toBe(false)
    const thing: Item = {
      id: 'invented',
      name: { fa: 'قوطی', en: 'tin' },
      qty: 1,
      category: 'misc',
      wear: 30,
      seen: { wear: 30, day: 1, time: '03:00' },
      note: { fa: 'لبه‌اش خم شده.', en: 'Its rim is bent.' },
    }
    // The note is the only description that exists, and it survives to the sheet.
    expect(describeItem(thing, 'fa').detail).toBe('لبه‌اش خم شده.')
  })

  it('bands wear monotonically so the prose and the simulation agree', () => {
    expect(wearBand(0)).toBe('sound')
    expect(wearBand(30)).toBe('worn')
    expect(wearBand(60)).toBe('failing')
    expect(wearBand(95)).toBe('broken')
  })
})
