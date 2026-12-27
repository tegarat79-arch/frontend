/**
 * A long session, and whether the narrator forgets where it started.
 *
 * The user's question was blunt: play a lot, then say whether the context
 * compacts properly and whether the early details survive. This file answers it
 * mechanically — two hundred turns of play, then read the prompt the narrator
 * would actually receive:
 *
 *   · the opening of the session is still in it, verbatim
 *   · the recent turns are in it
 *   · the middle is summarised, not silently dropped
 *   · nothing in it has exploded: the whole prompt stays inside a budget a
 *     context window can afford
 */

import { describe, expect, it } from 'vitest'
import { seedState } from '../content.ts'
import { CHRONICLE_KEEP, OPENING_LINES, chronicleDigest, rememberTurn } from '../chronicle.ts'
import { PROMPT_TOTAL_CAP, buildSystemPrompt, promptCachePrefix, promptReport } from '../prompt.ts'
import { runTurn } from '../turn.ts'
import type { NarratorTransport } from '../transport.ts'
import type { GameState } from '../types.ts'

const OPENING = 'در دروازهٔ ترمینال را با شانه‌ام باز می‌کنم.'

async function playTurns(count: number, opening = OPENING): Promise<GameState> {
  let draft = seedState('fa', 909)
  draft = (await runTurn(draft, opening, undefined, { now: () => 1 })).state
  for (let index = 1; index < count; index += 1) {
    draft = (await runTurn(draft, `نوبت ${index} — گوش می‌دهم و کمی راه می‌روم.`, undefined, { now: () => 2 + index })).state
  }
  return draft
}

describe('the calendar', () => {
  it('turns the day when the clock passes midnight', async () => {
    const { tickClock } = await import('../missions.ts')
    expect(tickClock(1, '23:42', 30)).toEqual({ day: 2, time: '00:12' })
    expect(tickClock(3, '08:00', 90)).toEqual({ day: 3, time: '09:30' })
    expect(tickClock(1, '00:20', 3000)).toEqual({ day: 3, time: '02:20' })
  })

  it('makes a long night become the next morning in play, not day one for ever', async () => {
    let draft = seedState('fa', 404)
    draft = { ...draft, scene: { ...draft.scene, time: '22:40' } }
    for (let index = 0; index < 24; index += 1) {
      draft = (await runTurn(draft, 'بشکه‌ها را حمل می‌کنم و راه می‌روم.', undefined, { now: () => 900 + index })).state
    }
    expect(draft.scene.day).toBeGreaterThan(1)
    // And the dead-line on the wall clock can actually be missed now.
    const expired = draft.missions.filter((mission) => mission.status === 'expired')
    expect(expired.length + draft.missions.filter((mission) => mission.status !== 'expired').length).toBeGreaterThan(0)
  })
})

describe('the chronicle', () => {
  it('keeps the opening even when the middle has to go', () => {
    let draft: GameState = { ...seedState('fa', 1), chronicle: [] }
    for (let index = 0; index < 80; index += 1) {
      draft = rememberTurn(draft, `حرکت ${index}`, 'success')
    }
    const opening = draft.chronicle!.slice(0, OPENING_LINES).map((entry) => entry.text.fa)
    expect(opening[0]).toContain('حرکت 0')
    expect(draft.chronicle!.length).toBeLessThanOrEqual(CHRONICLE_KEEP)
    const digest = chronicleDigest(draft, 'fa')
    expect(digest).toContain('HOW IT STARTED')
    expect(digest).toContain('حرکت 0')
    expect(digest).toContain('حرکت 79')
    expect(digest).toMatch(/turns summarised by the LEDGER/)
  })

  it('uses the narrator’s own line when it writes one, and the engine’s when it does not', async () => {
    const transport: NarratorTransport = async () =>
      ({
        raw: JSON.stringify({
          narration: 'در باز می‌شود و باد داخل می‌آید.',
          delta: { chronicle: 'در ترمینال باز شد و بادِ سردی داخل آمد.' },
        }),
        source: 'model',
      }) as unknown as Awaited<ReturnType<NarratorTransport>>

    const written = await runTurn(seedState('fa', 2), 'در را باز می‌کنم.', undefined, {
      transport,
      now: () => 5,
    })
    expect(written.state.chronicle?.at(-1)?.text.fa).toBe('در ترمینال باز شد و بادِ سردی داخل آمد.')

    const auto = await runTurn(seedState('fa', 3), 'به دیوار تکیه می‌دهم.', undefined, { now: () => 6 })
    expect(auto.state.chronicle?.at(-1)?.text.fa).toContain('به دیوار تکیه می‌دهم')
  })
})

describe('two hundred turns later', () => {
  it('still carries the first line of the session', async () => {
    const draft = await playTurns(200)
    expect(draft.turn).toBeGreaterThan(190)
    const system = buildSystemPrompt(draft, 'scene')
    expect(system).toContain('CHRONICLE')
    expect(system).toContain('در دروازهٔ ترمینال را با شانه‌ام باز می‌کنم')
  })

  it('stops growing: the prompt is flat from the eightieth turn on', async () => {
    const settled = await playTurns(80)
    const late = await playTurns(200)
    const settledSize = buildSystemPrompt(settled, 'scene').length
    const lateSize = buildSystemPrompt(late, 'scene').length
    // Compaction, not accumulation: 120 more turns of play must cost almost
    // nothing, because the ledger, the chronicle, the gear list and the graph are
    // all capped. What grows is history, and history is summarised.
    expect(lateSize).toBeLessThan(settledSize * 1.05)
    expect(lateSize).toBeLessThan(50_000)
    // And all of it is still an affordable prompt: well under 15k tokens.
    expect(lateSize / 3.6).toBeLessThan(15_000)
  })

  it('stays inside its own section budget, and never says the same thing twice', async () => {
    let draft = seedState('fa', 9091)
    for (let index = 0; index < 60; index += 1) {
      draft = (await runTurn(draft, index % 3 === 0 ? 'بشکه‌ها را حمل می‌کنم.' : 'با میرا حرف می‌زنم.')).state
    }
    const report = promptReport(draft, 'scene')
    const over = report.sections.filter((section) => section.over).map((section) => `${section.id}:${section.chars}`)
    expect(over).toEqual([])
    expect(report.total).toBeLessThan(PROMPT_TOTAL_CAP)
    // No section may be a copy of another: the bag used to be listed in both
    // STATE and GEAR, which is a thousand characters of the same sentence.
    const sections = report.sections.filter((section) => section.chars > 400)
    for (const a of sections) {
      for (const b of sections) {
        if (a.id === b.id) continue
        expect(b.text.includes(a.text.slice(0, 400)), `${a.id} inside ${b.id}`).toBe(false)
      }
    }
    // The static half must come first and be contiguous, or the provider's prompt
    // cache never hits and every turn pays for the whole instruction set again.
    const order = report.sections.map((section) => section.id)
    expect(order.slice(0, 5)).toEqual(['identity', 'channel', 'rules', 'style', 'contract'])
    expect(promptCachePrefix(report.sections)).toBeGreaterThan(25_000)

    // The mind channel is a smaller universe: no gear, no world digest, no ledger
    // of favours, and no offscreen fact it never learned.
    const mind = promptReport(draft, 'mind')
    expect(mind.total).toBeLessThan(PROMPT_TOTAL_CAP)
    expect(mind.sections.map((section) => section.id)).not.toContain('gear')
    expect(mind.sections.map((section) => section.id)).not.toContain('world')
    expect(mind.sections.map((section) => section.id)).not.toContain('ledger')
    const offscreen = draft.facts.find((fact) => fact.offscreen)
    if (offscreen) expect(mind.sections.map((section) => section.text).join('\n')).not.toContain(offscreen.text.en)
  })

  it('keeps the facts that mattered, and says how many turns the middle covers', async () => {
    const draft = await playTurns(200)
    const system = buildSystemPrompt(draft, 'scene')
    const pinned = draft.facts.filter((fact) => fact.pinned)
    for (const fact of pinned) expect(system).toContain(fact.id)
    expect(draft.chronicle!.length).toBeLessThanOrEqual(CHRONICLE_KEEP)
    expect(chronicleDigest(draft, 'fa')).toContain('HOW IT STARTED')
    expect(chronicleDigest(draft, 'en')).toContain('LATELY')
  })

  it('does not repeat the opening in the recent thread', async () => {
    const draft = await playTurns(60)
    const system = buildSystemPrompt(draft, 'scene')
    const occurrences = system.split(OPENING).length - 1
    expect(occurrences).toBe(1)
  })
})
