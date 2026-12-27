/**
 * Competence, on the scale the user asked for: 0–20 behind the scenes, words on
 * the screen, and growth that arrives as a side effect of living rather than from
 * a menu.
 *
 * The tests here are about three promises:
 *   · the player never reads a figure, and the narrator always does
 *   · doing a thing trains the thing — including the parts nobody aimed at
 *   · effort has general consequences: a haul costs wind and leaves a back sore
 */

import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'
import { levelOf, practise, readTask, skillsDigest, skillsFromOrigin } from '../skills.ts'
import { MAX_LEVEL, TRAITS, bandOf, bandProse, exertionOf, trainedBy } from '../traits.ts'
import { buildSystemPrompt } from '../prompt.ts'
import type { GameState } from '../types.ts'
import { play } from '../../test/play.ts'

const state = (): GameState => seedState('fa', 61)
const withPast = (past: string): GameState =>
  applyOrigin(state(), makeOrigin({ name: 'سارا', temperament: 'آرام', looks: 'لاغر', past, context: 'برای برادرم.' }, 1))

describe('the words are written, not stamped', () => {
  it('does not read the same sentence for two competences at one level', () => {
    // A sheet where four rows share one sentence is a table of numbers wearing a
    // sentence — the exact thing the brief asked to avoid.
    for (const level of [1, 5, 8, 11, 15, 19]) {
      const lines = TRAITS.map((entry) => bandProse(level, 'fa', entry.id))
      expect(new Set(lines).size, `level ${level}`).toBe(lines.length)
      const english = TRAITS.map((entry) => bandProse(level, 'en', entry.id))
      expect(new Set(english).size, `level ${level} en`).toBe(english.length)
    }
  })

  it('says something a person could say about themselves, and no figure', () => {
    for (const entry of TRAITS) {
      for (const level of [0, 2, 5, 8, 11, 15, 20]) {
        const line = bandProse(level, 'fa', entry.id)
        expect(line).not.toMatch(/\d|[۰-۹]/)
        expect(line.length).toBeGreaterThan(15)
        expect(line.length).toBeLessThan(160)
      }
    }
  })
})

describe('a new session is a new body', () => {
  it('does not leak one session’s training into the next', async () => {
    const first = applyOrigin(
      seedState('fa', 812),
      makeOrigin({ name: 'الف', temperament: 'آرام', looks: 'لاغر', past: 'بهیار بیمارستان صحرایی بودم.', context: '' }, 1),
    )
    expect(levelOf(first, 'medical')).toBeGreaterThanOrEqual(10)
    // Play the first session hard…
    let played = first
    for (let index = 0; index < 6; index += 1) {
      played = (await play(played, 'زخم را بخیه می‌زنم و پانسمان می‌کنم.')).state
    }
    // …then start again. The second body must be the plain baseline.
    const second = seedState('fa', 813)
    expect(levelOf(second, 'medical')).toBe(0)
    expect(levelOf(second, 'reading')).toBeLessThanOrEqual(3)
    expect(second.player.skills.every((skill) => skill.practice === 0)).toBe(true)
  })
})

describe('the scale', () => {
  it('covers 0–20 in seven bands, and the prose never prints a figure', () => {
    const seen = new Set<string>()
    for (let level = 0; level <= MAX_LEVEL; level += 1) {
      seen.add(bandOf(level))
      const prose = bandProse(level, 'fa')
      expect(prose.length).toBeGreaterThan(10)
      expect(prose).not.toMatch(/\d|[۰-۹]/)
      expect(bandProse(level, 'en')).not.toMatch(/\d/)
    }
    expect([...seen]).toEqual(['none', 'novice', 'apprentice', 'working', 'skilled', 'professional', 'master'])
    expect(bandOf(MAX_LEVEL)).toBe('master')
  })

  it('has eighteen competences, and every one can be trained by something', () => {
    expect(TRAITS).toHaveLength(18)
    for (const entry of TRAITS) {
      expect(entry.trains).toBeInstanceOf(RegExp)
      expect(entry.name.fa.length).toBeGreaterThan(2)
      expect(entry.name.en.length).toBeGreaterThan(2)
    }
    expect(TRAITS.map((entry) => entry.id)).toEqual(expect.arrayContaining(['cooking', 'nerve', 'shooting', 'melee']))
  })
})

describe('a past is a starting figure, not a wish', () => {
  it('reads trades into the middle of the scale', () => {
    expect(levelOf(withPast('ده سال مهندس سازه بودم.'), 'technical')).toBeGreaterThanOrEqual(10)
    expect(levelOf(withPast('آشپز بودم، دیگ پنجاه نفره را می‌چرخاندم.'), 'cooking')).toBeGreaterThanOrEqual(10)
    expect(levelOf(withPast('سرباز بودم.'), 'shooting')).toBeGreaterThanOrEqual(8)
    expect(levelOf(withPast('سرباز بودم.'), 'melee')).toBeGreaterThan(0)
  })

  it('leaves the rest at zero — and refuses the professional version of them', () => {
    const cook = withPast('آشپز بودم.')
    expect(levelOf(cook, 'technical')).toBe(0)
    expect(readTask(cook, 'ستون‌های سقف را حساب می‌کنم.')?.refusal).toBe(true)
    expect(levelOf(cook, 'shooting')).toBe(0)
  })

  it('never invents a figure above the ceiling', () => {
    for (const skill of withPast('مهندس سازه، سرباز، آشپز، دلال، شکارچی، راننده.').player.skills) {
      expect(skill.level).toBeLessThanOrEqual(MAX_LEVEL)
    }
    expect(skillsFromOrigin('هیچ‌کس.', 'fa')).toHaveLength(0)
  })
})

describe('practice is a side effect of the sentence', () => {
  const attempt = (outcome: 'success' | 'partial' | 'failure') =>
    ({ outcome, odds: 0.5, roll: 0.2, band: 'risky', modifiers: [], cost: { minutes: 5 } }) as never

  it('trains everything the action actually used, not just its headline', () => {
    const heavy = trainedBy('بشکهٔ آب را روی شانه بلند می‌کنم و تا انتهای کوچه حمل می‌کنم.')
    const ids = heavy.map((entry) => entry.id)
    expect(ids).toContain('strength')
    expect(ids).toContain('endurance')
    expect(ids.length).toBeGreaterThanOrEqual(2)

    const talk = trainedBy('به کریم می‌گویم سهمیه‌ام را پس بدهد و منتظرش می‌مانم.')
    expect(talk.map((entry) => entry.id)).toEqual(expect.arrayContaining(['nerve']))

    const lie = trainedBy('به میرا دروغ می‌گویم که آب را من پیدا کردم.')
    expect(lie.map((entry) => entry.id)).toContain('deception')
  })

  it('adds a competence to the sheet the first time it is tried', () => {
    const before = state()
    expect(before.player.skills.some((skill) => skill.id === 'cooking')).toBe(false)
    const after = practise(before, 'آتش روشن می‌کنم و سهمیه را در قابلمه می‌پزم.', attempt('success'))
    const cooking = after.find((skill) => skill.id === 'cooking')
    expect(cooking).toBeDefined()
    expect(cooking!.practice).toBeGreaterThan(0)
    expect(buildSystemPrompt({ ...before, player: { ...before.player, skills: after } }, 'scene')).toContain('cooking:')
  })

  it('takes many sessions to become a professional, and failure still teaches a little', () => {
    let draft = state()
    const start = levelOf(draft, 'medical')
    for (let index = 0; index < 5; index += 1) {
      draft = { ...draft, player: { ...draft.player, skills: practise(draft, 'زخم را پانسمان می‌کنم.', attempt('failure')) } }
    }
    const after = draft.player.skills.find((skill) => skill.id === 'medical')!
    expect(after.level).toBe(start)
    expect(after.practice).toBeGreaterThan(0)
    expect(bandOf(after.level)).toBe('none')
  })
})

describe('effort has general consequences', () => {
  it('charges wind and water for heavy work, and sometimes the back', () => {
    const draft = state()
    const heavy = exertionOf(draft, 'بشکه را بلند می‌کنم و حمل می‌کنم تا انبار.')
    expect(heavy?.vitals.stamina).toBeLessThan(0)
    expect(heavy?.vitals.thirst).toBeGreaterThan(0)
    expect(exertionOf(draft, 'به میرا نگاه می‌کنم.')).toBeUndefined()
  })

  it('leaves a sore body on the sheet after a hard day, and clears it later', async () => {
    let draft = state()
    const soreTurns: string[] = []
    for (let index = 0; index < 12; index += 1) {
      draft = (await play(draft, 'بشکه‌های آب را بلند می‌کنم و تا انبار حمل می‌کنم.')).state
      if (draft.player.conditions.some((condition) => condition.id === 'sore-body')) soreTurns.push('sore')
    }
    expect(soreTurns.length).toBeGreaterThan(0)
    // The complaint is temporary: nothing in the body is permanent unless the
    // story makes it so.
    const sore = draft.player.conditions.find((condition) => condition.id === 'sore-body')
    if (sore) expect(sore.turns).toBeGreaterThan(0)
  })
})

describe('the figure is the narrator’s, the words are the player’s', () => {
  it('gives the narrator the figure, the band word and the untrained list', () => {
    const draft = withPast('ده سال مهندس سازه بودم.')
    const digest = skillsDigest(draft, 'fa')
    expect(digest).toMatch(/technical: 1[0-9]\/20 \(/)
    expect(digest).toMatch(/endurance: \d+\/20/)
    expect(digest).toContain('not trained at all')
    expect(digest).toContain('never a number')
    // The narrator is told the player's view is words, and that effort has
    // consequences beyond the declared action.
    expect(digest).toContain('side effect')
  })

  it('says nothing at all when nothing has been trained', () => {
    const bare: GameState = { ...state(), player: { ...state().player, skills: [] } }
    expect(skillsDigest(bare, 'fa')).toBe('')
  })
})
