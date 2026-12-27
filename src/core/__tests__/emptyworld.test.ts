/**
 * The game starts from nothing.
 *
 * Every earlier version shipped a world: an authored cast, a fixed bag with a
 * rifle in it, three incidents, five opening situations, name and place pools. The
 * player's form was a small formality on top of a story already written. This suite
 * pins the opposite: before the narrator speaks there is no city at all, and
 * everything that exists afterwards came out of the model's own invention and was
 * recorded by it.
 */

import { describe, expect, it } from 'vitest'
import { freshState } from '../content.ts'
import { openScene } from '../opening.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'
import type { NarratorTransport } from '../transport.ts'

const empty = () => freshState('fa', 7)

describe('a session before the first paragraph', () => {
  it('has no cast, no bag, no events, no places, no facts, no cards', () => {
    const state = empty()
    expect(state.characters).toEqual([])
    expect(state.relations).toEqual([])
    expect(state.inventory).toEqual([])
    expect(state.missions).toEqual([])
    expect(state.facts).toEqual([])
    expect(state.edges).toEqual([])
    expect(state.world.places).toEqual([])
    expect(state.cards).toEqual([])
    expect(state.log).toEqual([])
    expect(state.player.conditions).toEqual([])
  })

  it('states nothing about the scene: place, hour and weather are the narrator’s', () => {
    const state = empty()
    expect(state.scene.place.fa).toBe('')
    expect(state.scene.place.en).toBe('')
    expect(state.scene.time).toBe('')
    expect(state.scene.weather?.fa ?? '').toBe('')
  })

  it('keeps only the player’s own words from the form', () => {
    const state = applyOrigin(
      empty(),
      makeOrigin(
        {
          name: 'سارا',
          temperament: 'آرام',
          looks: 'لاغر',
          past: 'کارگر بارانداز',
          context: 'دیشب دیر رسیدم',
          start: 'پشت بام مسجد',
          keepsake: 'یک قوطی کبریت',
        },
        1,
      ),
    )
    expect(state.player.name.fa).toBe('سارا')
    // Their starting point is theirs to state and the narrator's to name: an answer is
    // a sentence, not a place label, so the header stays empty until the model decides.
    expect(state.scene.place.fa).toBe('')
    // Their keepsake is the only thing in the bag, and it is theirs.
    expect(state.inventory).toHaveLength(1)
    expect(state.inventory[0]?.name.fa).toBe('یک قوطی کبریت')
    // Still nobody else, still nowhere else.
    expect(state.characters).toEqual([])
    expect(state.missions).toEqual([])
  })
})

describe('the world comes from the narrator', () => {
  it('records what the opening paragraph invents', async () => {
    const state = applyOrigin(
      empty(),
      makeOrigin({ name: 'سارا', temperament: 'آرام', looks: 'لاغر', past: 'کارگر', context: '' }, 1),
    )
    const transport: NarratorTransport = async () => ({
      source: 'model',
      raw: [
        '```json',
        JSON.stringify({
          narration: 'بوی نفت می‌آید و پشت سرت کسی نفس می‌کشد.',
          delta: {
            scene: {
              time: '04:10',
              place: { fa: 'رختشوی‌خانه', en: 'The laundry' },
              weather: { fa: 'بخار', en: 'Steam' },
              threat: 1,
            },
            addCharacters: [
              {
                id: 'nurse',
                name: { fa: 'فرشته', en: 'Fereshteh' },
                role: { fa: 'پرستار بازنشسته', en: 'retired nurse' },
                speech: { fa: 'آرام', en: 'quiet' },
                drives: { want: { fa: 'برود', en: 'out' }, fear: { fa: 'آب', en: 'water' } },
                agenda: {
                  id: 'agenda-nurse',
                  title: { fa: 'رفتن', en: 'leaving' },
                  progress: 0,
                  onComplete: { fa: 'رفت', en: 'left' },
                  targetId: 'water',
                },
                presence: 'present',
                pull: 50,
              },
            ],
            addItems: [{ id: 'tin', name: { fa: 'حلبی', en: 'tin' }, qty: 1, category: 'misc' }],
            addMissions: [
              {
                id: 'water',
                kind: 'event',
                title: { fa: 'آب', en: 'Water' },
                summary: { fa: 'کسی شیر را بست', en: 'somebody closed the valve' },
                status: 'open',
                urgency: 2,
              },
            ],
            cards: [
              { id: 'a', kind: 'say', title: { fa: 'الف', en: 'A' }, description: { fa: 'الف', en: 'A' }, prompt: { fa: 'الف', en: 'A' } },
              { id: 'b', kind: 'do', title: { fa: 'ب', en: 'B' }, description: { fa: 'ب', en: 'B' }, prompt: { fa: 'ب', en: 'B' } },
              { id: 'c', kind: 'observe', title: { fa: 'ج', en: 'C' }, description: { fa: 'ج', en: 'C' }, prompt: { fa: 'ج', en: 'C' } },
            ],
          },
        }),
        '```',
      ].join('\n'),
    })

    const opened = await openScene(state, { transport, now: () => 3 })
    expect(opened.log).toHaveLength(1)
    // The scene the model decided on is the scene the app now has.
    expect(opened.scene.place.fa).toBe('رختشوی‌خانه')
    expect(opened.scene.time).toBe('04:10')
    expect(opened.scene.weather?.fa).toBe('بخار')
    // Its cast, its object, its event, its row.
    expect(opened.characters.map((c) => c.id)).toEqual(['nurse'])
    expect(opened.inventory.map((i) => i.id)).toContain('tin')
    expect(opened.missions.map((m) => m.id)).toEqual(['water'])
    expect(opened.cards).toHaveLength(3)
  })

  it('has no name or place pool left to draw from', async () => {
    const names = await import('../names.ts')
    expect('NAME_POOL' in names).toBe(false)
    expect('suggestName' in names).toBe(false)
    expect('suggestPlace' in names).toBe(false)
  })
})
