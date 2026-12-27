import { describe, expect, it } from 'vitest'
import { seedState } from '../content.ts'
import { buildPromptBundle, buildSystemPrompt } from '../prompt.ts'
import { runTurn } from '../turn.ts'
import type { NarratorTransport } from '../transport.ts'

const modelReply = JSON.stringify({
  narration: 'سنگینی هوا روی شانه‌هایت می‌نشیند و صدای تق‌تق نزدیک‌تر می‌شود.',
  delta: {
    scene: { time: '04:05', threat: 2 },
    vitals: { stamina: -4, thirst: 5 },
    cards: [
      {
        id: 'hide',
        kind: 'do',
        title: { fa: 'پنهان شو', en: 'Hide' },
        description: { fa: 'پشت ستون', en: 'Behind the column' },
        prompt: { fa: 'پنهان می‌شوم', en: 'I hide' },
      },
    ],
    relations: [{ id: 'mira', trust: -8 }],
    missions: [{ id: 'water-first', urgency: 3 }],
  },
})

const transport: NarratorTransport = async () => ({ raw: modelReply, source: 'model' })

describe('prompt assembly', () => {
  const state = seedState('fa', 7)

  it('carries identity, state and contract sections', () => {
    const system = buildSystemPrompt(state)
    expect(system).toContain('second-person')
    expect(system).toContain('STATE')
    expect(system).toContain('Reply with **one** JSON object')
    expect(system).toContain('Persian')
    // The imagery law: the narrator has to make the scene visible, not just move
    // numbers. It is part of the assembled prompt, not only of a doc.
    expect(system).toContain('Make it visible')
    expect(system).toContain('The body is the camera')
    expect(system).toContain('Light must have a source')
    expect(system).toContain('sketch what happened')
    expect(system).toContain('imagery law')
    expect(system).toContain('میرا')
  })

  it('speaks the active language', () => {
    // The identity document names both languages on purpose; what must follow the
    // active language is the contract the model answers into.
    const english = buildSystemPrompt({ ...state, lang: 'en' })
    const farsi = buildSystemPrompt({ ...state, lang: 'fa' })
    expect(english).toContain('must be in English')
    expect(english).not.toContain('must be in Persian (فارسی)')
    expect(farsi).toContain('must be in Persian (فارسی)')
  })

  it('sends the recent thread plus the player action', () => {
    const bundle = buildPromptBundle(state, 'گوش می‌دهم')
    expect(bundle.messages).toHaveLength(3)
    expect(bundle.messages.at(-1)?.content).toContain('گوش می‌دهم')
    expect(bundle.messages[0]?.content).toContain('RECENT THREAD')
  })
})

describe('runTurn', () => {
  it('applies the model delta and records both sides of the exchange', async () => {
    const state = seedState('fa', 11)
    const { state: next, result } = await runTurn(state, 'گوش می‌دهم', undefined, {
      transport,
      now: () => 1_000,
    })

    expect(result.source).toBe('model')
    expect(next.turn).toBe(state.turn + 1)
    expect(next.scene.threat).toBe(2)
    expect(next.scene.time).toBe('04:05')
    expect(next.cards).toHaveLength(1)
    expect(next.cards[0]?.id).toBe('hide')
    expect(next.relations.find((r) => r.id === 'mira')?.trust).toBeLessThan(
      state.relations.find((r) => r.id === 'mira')?.trust ?? 0,
    )
    expect(next.log.at(-2)?.role).toBe('player')
    expect(next.log.at(-1)?.role).toBe('narrator')
    expect(next.log.at(-1)?.text.fa).toContain('تق‌تق')
  })

  it('falls back to the offline narrator when the transport throws', async () => {
    const state = seedState('fa', 12)
    const failing: NarratorTransport = async () => {
      throw new Error('provider 429')
    }
    const { state: next, result } = await runTurn(state, 'دنبال آب می‌روم', undefined, {
      transport: failing,
      now: () => 2_000,
    })
    expect(result.source).toBe('offline')
    expect(result.fallbackReason).toContain('429')
    expect(next.log.at(-1)?.role).toBe('narrator')
    expect(next.turn).toBe(state.turn + 1)
  })

  it('surfaces the error when offline fallback is disabled', async () => {
    const state = seedState('fa', 13)
    const failing: NarratorTransport = async () => {
      throw new Error('nope')
    }
    await expect(
      runTurn(state, 'x', undefined, { transport: failing, allowOffline: false }),
    ).rejects.toThrow('nope')
  })

  it('rejects empty actions', async () => {
    await expect(runTurn(seedState('fa', 14), '   ')).rejects.toThrow('empty player action')
  })

  it('is deterministic without a transport', async () => {
    const state = seedState('fa', 15)
    const first = await runTurn(state, 'گوش می‌دهم', undefined, { now: () => 5 })
    const second = await runTurn(state, 'گوش می‌دهم', undefined, { now: () => 5 })
    expect(first.state.log.at(-1)?.text).toEqual(second.state.log.at(-1)?.text)
    expect(first.state.player.vitals).toEqual(second.state.player.vitals)
  })

  it('drifts needs forward every turn', async () => {
    const state = seedState('en', 16)
    const { state: next } = await runTurn(state, 'I wait', undefined, { now: () => 9 })
    expect(next.player.vitals.thirst).toBeGreaterThanOrEqual(state.player.vitals.thirst)
    expect(next.player.vitals.hunger).toBeGreaterThan(state.player.vitals.hunger)
  })
})

describe('who wrote the turn', () => {
  it('labels model prose as the model’s and local prose as local', async () => {
    const state = seedState('fa', 21)

    const withModel = await runTurn(state, 'گوش می‌دهم', undefined, { transport, now: () => 1_000 })
    const modelEntry = withModel.state.log.filter((entry) => entry.role === 'narrator').at(-1)
    expect(modelEntry?.source).toBe('model')

    const local = await runTurn(state, 'گوش می‌دهم', undefined, { now: () => 1_000 })
    const localEntry = local.state.log.filter((entry) => entry.role === 'narrator').at(-1)
    expect(localEntry?.source).toBe('offline')
  })

  it('labels a turn local when the transport fails, and keeps the reason', async () => {
    const state = seedState('fa', 22)
    const broken: NarratorTransport = async () => {
      throw new Error('the model answered but sent no prose')
    }
    const { state: next, result } = await runTurn(state, 'گوش می‌دهم', undefined, {
      transport: broken,
      now: () => 1_000,
    })
    expect(result.source).toBe('offline')
    expect(result.fallbackReason).toContain('no prose')
    const entry = next.log.filter((row) => row.role === 'narrator').at(-1)
    expect(entry?.source).toBe('offline')
  })
})
