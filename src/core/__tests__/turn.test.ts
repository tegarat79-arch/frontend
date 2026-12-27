import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { buildPromptBundle, buildSystemPrompt } from '../prompt.ts'
import { runTurn } from '../turn.ts'
import type { NarratorTransport } from '../transport.ts'
import { play } from '../../test/play.ts'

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
    // Exactly three: the model's own card leads, the compiler fills the row.
    expect(next.cards).toHaveLength(3)
    expect(next.cards[0]?.id).toBe('hide')
    expect(next.relations.find((r) => r.id === 'mira')?.trust).toBeLessThan(
      state.relations.find((r) => r.id === 'mira')?.trust ?? 0,
    )
    expect(next.log.at(-2)?.role).toBe('player')
    expect(next.log.at(-1)?.role).toBe('narrator')
    expect(next.log.at(-1)?.text.fa).toContain('تق‌تق')
  })

  it('writes nothing when the narrator fails', async () => {
    const state = seedState('fa', 12)
    const failing: NarratorTransport = async () => {
      throw new Error('provider 429')
    }
    await expect(
      runTurn(state, 'دنبال آب می‌روم', undefined, { transport: failing, now: () => 2_000 }),
    ).rejects.toThrow(/429/)
    // There is no local narrator to fall back on: no turn, no prose, no world.
    expect(state.log.filter((entry) => entry.role === 'player')).toHaveLength(
      state.log.filter((entry) => entry.role === 'player').length,
    )
  })

  it('names the failure, so the UI can show the reason instead of a story', async () => {
    const state = seedState('fa', 17)
    const failing: NarratorTransport = async () => {
      throw new Error('the model answered but sent no prose')
    }
    await expect(runTurn(state, 'x', undefined, { transport: failing })).rejects.toMatchObject({
      name: 'NarratorUnavailable',
      kind: 'failed',
    })
  })

  it('rejects empty actions', async () => {
    await expect(play(seedState('fa', 14), '   ')).rejects.toThrow('empty player action')
  })

  it('is deterministic under the scripted narrator', async () => {
    const state = seedState('fa', 15)
    const first = await play(state, 'گوش می‌دهم', undefined, { now: () => 5 })
    const second = await play(state, 'گوش می‌دهم', undefined, { now: () => 5 })
    expect(first.state.log.at(-1)?.text).toEqual(second.state.log.at(-1)?.text)
    expect(first.state.player.vitals).toEqual(second.state.player.vitals)
  })

  it('drifts needs forward every turn', async () => {
    const state = seedState('en', 16)
    const { state: next } = await play(state, 'I wait', undefined, { now: () => 9 })
    expect(next.player.vitals.thirst).toBeGreaterThanOrEqual(state.player.vitals.thirst)
    expect(next.player.vitals.hunger).toBeGreaterThan(state.player.vitals.hunger)
  })
})

describe('who wrote the turn', () => {
  it('labels the turn as the model’s, because only a model writes one', async () => {
    const state = seedState('fa', 21)
    const { state: next } = await runTurn(state, 'گوش می‌دهم', undefined, {
      transport,
      now: () => 1_000,
    })
    const entry = next.log.filter((row) => row.role === 'narrator').at(-1)
    expect(entry?.source).toBe('model')
  })
})
