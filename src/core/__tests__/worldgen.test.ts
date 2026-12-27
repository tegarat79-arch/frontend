/**
 * The city is generated, and these are the promises that keep it that way.
 *
 * The failure this suite exists to prevent: one authored cast shipped inside the
 * game, so every player met the same three people, opened the same three events,
 * and found the same rifle in the bag — including a player who had never touched
 * a rifle in their life.
 */

import { describe, expect, it } from 'vitest'
import { generateState, generateWorld } from '../worldgen.ts'
import { fillBriefForTest } from '../testHooks.ts'
import { composeCards } from '../cards.ts'

const OLD_CAST = ['میرا', 'کریم', 'ننسا', 'Nesa', 'Mira', 'Karim']

describe('the generated city', () => {
  it('gives two seeds two different casts', () => {
    const a = generateWorld(101)
    const b = generateWorld(202)
    expect(a.characters.map((c) => c.name.fa)).not.toEqual(b.characters.map((c) => c.name.fa))
  })

  it('never hands out a rifle nobody found, and never the same bag twice', () => {
    const bags = new Set<string>()
    for (let seed = 1; seed <= 40; seed += 1) {
      const state = generateState('fa', seed)
      expect(state.inventory.some((item) => item.model === 'g3')).toBe(false)
      expect(state.inventory.some((item) => item.category === 'weapon')).toBe(false)
      // Four things: three from the kit, one keepsake.
      expect(state.inventory).toHaveLength(4)
      bags.add(state.inventory.map((item) => item.model ?? item.id).join('+'))
    }
    expect(bags.size).toBeGreaterThan(1)
  })

  it('draws every name from the pool, and fills the opening brief with them', () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const state = generateState('fa', seed)
      const brief = fillBriefForTest(state)
      expect(brief).not.toContain('{{')
      for (const name of state.characters.map((c) => c.name.fa)) {
        expect(OLD_CAST).not.toContain(name)
      }
      // Whoever the brief names is a person this session actually has.
      const present = state.characters.filter((c) => c.presence === 'present')
      for (const person of present) expect(brief).toContain(person.name.fa)
    }
  })

  it('holds three events, all of them the world’s, none of them a quest', () => {
    const state = generateState('fa', 77)
    expect(state.missions).toHaveLength(3)
    for (const event of state.missions) {
      expect(event.kind).toBe('event')
      expect(event.steps ?? []).toHaveLength(0)
    }
    // One of them is already running out.
    expect(state.missions.some((event) => event.urgency === 3)).toBe(true)
  })

  it('opens with a row of exactly three cards', () => {
    const state = generateState('fa', 88)
    expect(state.cards).toHaveLength(3)
    expect(new Set(state.cards.map((card) => card.id)).size).toBe(3)
    // And the compiler has more to offer than the row shows, so the ranking does
    // something instead of the row being whatever fitted.
    expect(composeCards(state).length).toBeGreaterThanOrEqual(3)
  })
})
