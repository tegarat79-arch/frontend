import { describe, expect, it } from 'vitest'
import { dicts, dir, num, t } from '../i18n.ts'
import { freshState } from '../content.ts'
import { seedState } from '../../test/fixture.ts'

describe('dictionaries', () => {
  it('have exactly the same keys in both languages', () => {
    const faKeys = Object.keys(dicts.fa).sort()
    const enKeys = Object.keys(dicts.en).sort()
    expect(enKeys).toEqual(faKeys)
  })

  it('have no empty strings', () => {
    for (const [lang, dict] of Object.entries(dicts)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value, `${lang}.${key}`).toBeTruthy()
      }
    }
  })

  it('map direction and numerals', () => {
    expect(dir('fa')).toBe('rtl')
    expect(dir('en')).toBe('ltr')
    expect(num('fa', 42)).toBe('۴۲')
    expect(num('en', 42)).toBe('42')
    expect(t('en', 'inventory')).toBe('Inventory')
  })
})

describe('seed content', () => {
  it('is fully bilingual', () => {
    const state = seedState('fa', 1)
    for (const mission of state.missions) {
      expect(mission.title.fa).toBeTruthy()
      expect(mission.title.en).toBeTruthy()
      expect(mission.summary.fa).toBeTruthy()
      expect(mission.summary.en).toBeTruthy()
    }
    for (const item of state.inventory) {
      expect(item.name.fa).toBeTruthy()
      expect(item.name.en).toBeTruthy()
    }
    for (const card of state.cards) {
      expect(card.title.fa).toBeTruthy()
      expect(card.title.en).toBeTruthy()
      expect(card.prompt.fa).toBeTruthy()
      expect(card.prompt.en).toBeTruthy()
    }
  })

  it('opens with an empty page and an empty world: the first paragraph is the narrator’s', () => {
    const state = freshState('fa', 1)
    expect(state.log).toHaveLength(0)
    // No place, no hour, no cast, no bag: the narrator invents them and records
    // them in the first delta.
    expect(state.scene.place.fa).toBe('')
    expect(state.scene.time).toBe('')
    expect(state.characters).toHaveLength(0)
    expect(state.inventory).toHaveLength(0)
  })
})
