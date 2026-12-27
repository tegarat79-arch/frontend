import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { openScene } from '../opening.ts'
import { NarratorUnavailable } from '../turn.ts'
import type { NarratorTransport } from '../transport.ts'

const narration = 'بوی گازوئیل اول می‌آید و بعد صدای خِرخِر فلزی از انتهای سالن.'

function answering(raw = JSON.stringify({ narration })): NarratorTransport {
  return async () => ({ raw, source: 'model' })
}

describe('opening a session', () => {
  it('writes the first paragraph with the narrator and labels it as the model’s', async () => {
    const state = seedState('fa', 31)
    expect(state.log).toHaveLength(0)

    const opened = await openScene(state, { transport: answering(), now: () => 5 })
    expect(opened.log).toHaveLength(1)
    expect(opened.log[0]?.role).toBe('narrator')
    expect(opened.log[0]?.source).toBe('model')
    expect(opened.log[0]?.text.fa).toBe(narration)
  })

  it('asks with the situation, not with a script', async () => {
    const state = seedState('fa', 32)
    const seen: { system: string; messages: Array<{ content: string }> }[] = []
    const spy: NarratorTransport = async (request) => {
      seen.push({ system: request.system, messages: request.messages })
      return { raw: JSON.stringify({ narration }), source: 'model' }
    }
    await openScene(state, { transport: spy })
    const prompt = seen[0]!
    expect(prompt.system).toContain('OPENING')
    // The brief names the place the seed drew; nothing pre-written leaks into it.
    expect(prompt.messages[0]?.content).toContain(state.scene.place.fa)
    expect(state.log).toHaveLength(0)
  })

  it('leaves the page empty when the narrator cannot answer', async () => {
    const state = seedState('fa', 33)
    const broken: NarratorTransport = async () => {
      throw new Error('provider 503')
    }
    await expect(openScene(state, { transport: broken })).rejects.toBeInstanceOf(NarratorUnavailable)
    expect(state.log).toHaveLength(0)
  })

  it('does not accept an empty paragraph as a scene', async () => {
    const state = seedState('fa', 34)
    await expect(
      openScene(state, { transport: answering(JSON.stringify({ narration: '   ' })) }),
    ).rejects.toThrow(/empty scene/i)
    expect(state.log).toHaveLength(0)
  })
})
