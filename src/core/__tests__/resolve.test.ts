/**
 * The adjudicator.
 *
 * The player commands; the world decides. These tests hold the two properties
 * that make that fair: the outcome is derived from state (never invented by the
 * model), and the model cannot overturn it — a lie in the prose still costs
 * blood, water and minutes.
 */

import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { buildSystemPrompt } from '../prompt.ts'
import { assessAttempt, attemptLine, checkDirective, classify } from '../resolve.ts'
import { scriptedReply } from '../../test/mockNarrator.ts'
import type { ActionCard, GameState } from '../types.ts'
import { play } from '../../test/play.ts'

const state = (mutate?: (draft: GameState) => void): GameState => {
  const base = seedState('fa', 777)
  if (!mutate) return base
  const draft = structuredClone(base)
  mutate(draft)
  return draft
}

const attempt = (input: string, mutate?: (draft: GameState) => void) =>
  assessAttempt(state(mutate), input)

describe('what the player is doing', () => {
  it('reads free text into an attempt kind', () => {
    expect(classify('به سمت مخزن راه می‌افتم.')).toBe('move')
    expect(classify('به میرا می‌گویم که دیشب کجا بودم.')).toBe('say')
    expect(classify('قوطی آب را باز می‌کنم.')).toBe('do')
    expect(classify('به صداها گوش می‌دهم.')).toBe('observe')
    expect(classify('در را با میلگرد باز می‌کنم.')).toBe('do')
    expect(classify('سریع از کوچه فرار می‌کنم.')).toBe('do')
    expect(classify('در را با شانه‌ام می‌شکنم.')).toBe('do')
  })

  it('promotes an interaction with a carried item to `use`', () => {
    expect(assessAttempt(state(), 'قوطی آب را باز می‌کنم.').kind).toBe('use')
    expect(assessAttempt(state(), 'زخم مچم را باز می‌کنم.').kind).toBe('do')
  })

  it('lets a card carry its own kind and intent', () => {
    const card: ActionCard = {
      id: 'x',
      kind: 'say',
      title: { fa: 'بپرس', en: 'Ask' },
      description: { fa: '…', en: '…' },
      prompt: { fa: 'می‌پرسم.', en: 'I ask.' },
    }
    expect(classify('هر چه', card)).toBe('say')
  })
})

describe('odds come from the situation', () => {
  it('is simple to look around in a quiet room', () => {
    const calm = attempt('به اطراف نگاه می‌کنم.', (draft) => {
      draft.scene.threat = 0
      draft.player.vitals = { health: 95, mind: 90, stamina: 90, hunger: 20, thirst: 20 }
    })
    expect(calm.kind).toBe('observe')
    expect(calm.band).toBe('sure')
    expect(calm.outcome).toBe('success')
  })

  it('charges for reaching for something that is not in the bag', () => {
    const missing = attempt('ماسک ضد گاز را استفاده می‌کنم.')
    const held = attempt('از قوطی آب استفاده می‌کنم.')
    expect(missing.odds).toBeLessThan(held.odds)
    expect(missing.modifiers.some((modifier) => modifier.label.en.includes('not on you'))).toBe(true)
    expect(missing.band).not.toBe('sure')
  })

  it('gets harder under fire, wounded and exhausted', () => {
    const easy = attempt('در را با شانه‌ام می‌شکنم.')
    const hard = attempt('در را با شانه‌ام می‌شکنم.', (draft) => {
      draft.scene.threat = 3
      draft.player.vitals = { health: 25, mind: 20, stamina: 15, hunger: 80, thirst: 85 }
    })
    expect(hard.odds).toBeLessThan(easy.odds)
    expect(hard.band === 'desperate' || hard.band === 'risky').toBe(true)
    expect(hard.modifiers.length).toBeGreaterThan(easy.modifiers.length)
  })

  it('reads the relationship before a request lands', () => {
    const cold = attempt('از میرا می‌خواهم همراهم بیاید.', (draft) => {
      draft.relations = draft.relations.map((relation) =>
        relation.id === 'mira' ? { ...relation, stance: -60 } : relation,
      )
    })
    const warm = attempt('از میرا می‌خواهم همراهم بیاید.', (draft) => {
      draft.relations = draft.relations.map((relation) =>
        relation.id === 'mira' ? { ...relation, stance: 70 } : relation,
      )
    })
    expect(warm.odds).toBeGreaterThan(cold.odds)
  })

  it('refuses to roll for someone who is not in the room', () => {
    const absent = attempt('به کریم می‌گویم آب را باز کند.')
    expect(absent.modifiers.some((modifier) => modifier.label.en.includes('not here'))).toBe(true)
  })

  it('stays inside plausible odds and replays identically', () => {
    const a = attempt('در را با شانه‌ام می‌شکنم.')
    const b = attempt('در را با شانه‌ام می‌شکنم.')
    expect(a).toEqual(b)
    expect(a.odds).toBeGreaterThanOrEqual(0.08)
    expect(a.odds).toBeLessThanOrEqual(0.97)
    expect(a.roll).toBeGreaterThanOrEqual(0)
    expect(a.roll).toBeLessThan(1)
  })

  it('separates success, partial and failure', () => {
    const outcomes = new Set<string>()
    for (const input of ['الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ذ', 'ر']) {
      outcomes.add(attempt(input, (draft) => {
        draft.scene.threat = 3
        draft.player.vitals = { health: 20, mind: 20, stamina: 10, hunger: 90, thirst: 90 }
      }).outcome)
    }
    expect(outcomes.has('failure')).toBe(true)
    expect(outcomes.size).toBeGreaterThan(1)
  })
})

describe('the verdict is binding', () => {
  it('tells the model the outcome and forbids overturning it', () => {
    const director = checkDirective(attempt('ماسک ضد گاز را استفاده می‌کنم.'))
    expect(director).toContain('CHECK')
    expect(director).toMatch(/OUTCOME: (SUCCESS|PARTIAL|FAILURE)/)
    expect(director).toContain('you do not overrule it')
    expect(director).toContain('does NOT happen')
  })

  it('appears in the system prompt only for scene turns', () => {
    const scene = buildSystemPrompt(state(), 'scene', attempt('در را می‌شکنم.'))
    const mind = buildSystemPrompt(state(), 'mind', attempt('در را می‌شکنم.'))
    expect(scene).toContain('CHECK (adjudicated by the engine')
    expect(mind).not.toContain('CHECK (adjudicated by the engine')
  })

  it('leaves a readable line for the thread, and nothing on success', () => {
    const failed = { ...attempt('ماسک ضد گاز را استفاده می‌کنم.'), outcome: 'failure' as const }
    const line = attemptLine(failed)
    expect(line?.fa).toContain('نشد')
    expect(line?.en).toContain('did not work')
    expect(attemptLine({ ...failed, outcome: 'success' })).toBeUndefined()
  })

  it('is described in the system prompt as the one law', () => {
    const system = buildSystemPrompt(state())
    expect(system).toContain('adjudicate, never obey')
    expect(system).toContain('Free speech is the main instrument')
    expect(system).toContain('The player can lose')
  })
})

describe('the world charges, whatever the prose says', () => {
  it('applies the cost of a failed attempt even when the model writes success', async () => {
    const base = state((draft) => {
      draft.scene.threat = 3
      draft.player.vitals = { health: 20, mind: 20, stamina: 55, hunger: 40, thirst: 40 }
    })
    // Find an input the world actually refuses — the roll is deterministic, so
    // this is a property of the state, not of luck in the test run.
    const refusing = ['الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'ژ']
      .map((input) => ({ input, judged: assessAttempt(base, input) }))
      .find((entry) => entry.judged.outcome === 'failure')
    expect(refusing).toBeDefined()

    const { state: next } = await play(base, refusing!.input, undefined, {
      // The narrator lies and writes a clean success.
      transport: async () => ({
        raw: JSON.stringify({ narration: 'در باز می‌شود و تو بیرون می‌آیی.' }),
        source: 'model',
      }),
    })

    expect(next.player.vitals.stamina).toBeLessThan(base.player.vitals.stamina)
    expect(next.scene.time).not.toBe(base.scene.time)
    const verdictEntry = next.log.find((entry) => entry.role === 'system' && /نشد|did not work/.test(entry.text.fa + entry.text.en))
    expect(verdictEntry).toBeDefined()
  })

  it('charges a failure exactly once, not twice', async () => {
    const base = state((draft) => {
      draft.scene.threat = 3
      draft.player.vitals = { health: 20, mind: 20, stamina: 60, hunger: 40, thirst: 40 }
    })
    const refusing = ['الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح']
      .map((input) => ({ input, judged: assessAttempt(base, input) }))
      .find((entry) => entry.judged.outcome === 'failure')
    expect(refusing).toBeDefined()

    const { state: next } = await play(base, refusing!.input)
    const price = refusing!.judged.cost
    const staminaSpent = refusing!.judged.cost.vitals.stamina ?? 0

    // Stamina: the check's price plus the turn's own drift — never twice the
    // price, which is what the old double-charge produced.
    const spent = base.player.vitals.stamina - next.player.vitals.stamina
    const priceOnly = Math.abs(staminaSpent)
    expect(spent).toBeGreaterThanOrEqual(priceOnly)
    expect(spent).toBeLessThanOrEqual(priceOnly + 4)

    // The clock moves by the check's minutes exactly: the narrator does not add.
    const [h1, m1] = base.scene.time.split(':').map(Number)
    const [h2, m2] = next.scene.time.split(':').map(Number)
    const moved = (h2! * 60 + m2!) - (h1! * 60 + m1!)
    expect(moved).toBe(price.minutes)
  })

  it('narrates a specific failure offline', () => {
    const base = state((draft) => {
      draft.scene.threat = 3
      draft.player.vitals = { health: 15, mind: 15, stamina: 10, hunger: 90, thirst: 90 }
    })
    const judged = assessAttempt(base, 'در انبار را با شانه‌ام می‌شکنم.')
    const reply = scriptedReply({
      state: base,
      input: judged.input,
      attempt: { ...judged, outcome: 'failure' },
    })
    expect(reply.narration).not.toBe('')
    // The narrator does not charge the bill: the turn does, once.
    expect(reply.delta?.vitals).toBeUndefined()
    expect(reply.delta?.scene?.time).toBeUndefined()
    expect(reply.delta?.scene?.threat).toBeUndefined()
  })
})
