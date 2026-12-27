import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { ageRipples, consequences, settleAttention, stir, sourceOf } from '../ripple.ts'
import { assessAttempt } from '../resolve.ts'
import { beatDue, worldPulse } from '../worldbeat.ts'
import { play } from '../../test/play.ts'

const base = () => seedState('fa', 11)

describe('the player is a disturbance, not the centre', () => {
  it('a shot is never only a shot: sound, casing, and somebody who heard it', () => {
    const state = base()
    const plan = consequences(state, 'به سمت آسمان شلیک می‌کنم.')
    const kinds = plan.ripples.map((ripple) => ripple.kind)
    expect(kinds).toContain('sound')
    expect(kinds).toContain('trace')
    expect(kinds).toContain('witness')
    expect(plan.attention).toBeGreaterThanOrEqual(80)
    // The echo names the place so the prose can place it, not just mention "noise".
    expect(plan.ripples[0]!.place?.fa).toBe(state.scene.place.fa)
    // The casing is a physical trace, and the prose says what it costs.
    expect(plan.ripples.find((r) => r.kind === 'trace')!.text.fa).toContain('پوکه')
  })

  it('quiet actions leave the world alone', () => {
    expect(sourceOf('منتظر می‌مانم و نفس می‌کشم.')).toBe('quiet')
    expect(consequences(base(), 'منتظر می‌مانم.').ripples).toHaveLength(0)
  })

  it('an echo dies before a mark does, and neither is un-happened', () => {
    const state = base()
    const plan = consequences(state, 'شلیک می‌کنم.')
    const withRipples = {
      ...state,
      world: { ...state.world, ripples: plan.ripples, attention: plan.attention },
    }
    // Sound (ttl 2) is gone after two decay passes; the trace becomes history.
    let next = withRipples
    for (let index = 0; index < 8; index += 1) next = ageRipples(next)
    expect(next.world.ripples.some((r) => r.kind === 'sound')).toBe(false)
    expect(next.facts.some((fact) => fact.text.fa.includes('پوکه'))).toBe(true)
  })

  it('attention decides whether the street comes to look', () => {
    const state = base()
    const loud = { ...state, world: { ...state.world, attention: 88 } }
    const stirred = stir(loud)
    expect(stirred.notices.length).toBeGreaterThan(0)
    expect(stirred.state.scene.threat).toBeGreaterThan(state.scene.threat)

    const quiet = { ...state, world: { ...state.world, attention: 10 } }
    const quietStir = stir(quiet)
    expect(quietStir.notices).toHaveLength(0)

    // And it cools when nothing feeds it.
    expect(settleAttention(loud).world.attention).toBeLessThan(88)
  })

  it('composes offscreen events from the state, without a fixed script', () => {
    // Walk a session forward and collect what the world says. The beats must be
    // different in kind — not one bank of sentences on a metronome.
    let state = { ...base(), turn: 1 }
    const seen: string[] = []
    for (let turn = 1; turn < 60; turn += 1) {
      const pulse = worldPulse({ ...state, turn })
      if (pulse.beat) {
        seen.push(pulse.beat.text.fa)
        expect(pulse.beat.text.fa.length).toBeGreaterThan(40)
        // Composed, not quoted: the sentence names who, where and the need.
        expect(pulse.beat.text.fa).toMatch(/ در /)
        expect(pulse.beat.text.fa).toMatch(/آب|برق|سرپناه|دارو|معامله|انتقام|ترس|صدا/)
      }
      state = { ...(pulse.state ?? state), turn }
    }
    expect(seen.length).toBeGreaterThanOrEqual(5)
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('lets the state decide when the world speaks, not a turn counter', () => {
    const quiet = base()
    const loud = { ...base(), world: { ...base().world, attention: 95 } }
    // Over the same window, a loud city produces at least as much news as a quiet
    // one — and the trigger is a condition rather than turn % 3.
    let quietDue = 0
    let loudDue = 0
    for (let turn = 1; turn < 60; turn += 1) {
      if (beatDue({ ...quiet, turn })) quietDue += 1
      if (beatDue({ ...loud, turn })) loudDue += 1
    }
    expect(loudDue).toBeGreaterThan(quietDue)
    expect(quietDue).toBeGreaterThan(0)
    expect(beatDue({ ...base(), world: { ...base().world, beats: [{ id: 'x', turn: 9, text: { fa: 'x', en: 'x' } }] } })).toBe(false)
  })

  it('a played shot raises attention and shows up in the world digest', async () => {
    const state = base()
    const { state: after, result } = await play(state, 'به سمت آسمان شلیک می‌کنم.')
    expect(after.world.attention).toBeGreaterThan(0)
    expect(after.world.ripples.length).toBeGreaterThan(0)
    expect(result.reply.narration.length).toBeGreaterThan(40)
    // The offline narrator names the echo instead of only the intent.
    expect(result.reply.narration).toMatch(/شلیک|صدا|پوکه/)
  })

  it('a shot can cost the player their quiet: threat climbs', async () => {
    let state = base()
    for (let index = 0; index < 3; index += 1) {
      const outcome = await play(state, 'شلیک می‌کنم و دوباره شلیک می‌کنم.')
      state = outcome.state
    }
    expect(state.world.attention).toBeGreaterThan(35)
    expect(state.scene.threat).toBeGreaterThanOrEqual(1)
  })

  it('does not conjure a person the player expected to find', async () => {
    const state = base()
    const absent = state.characters.find((character) => character.presence !== 'present')
    const name = absent!.name.fa
    const ask = assessAttempt(state, `رو به ${name} می‌گویم سهمیه‌ام را پس بدهد.`)
    expect(ask.modifiers.some((modifier) => modifier.label.fa.includes('اینجا نیست'))).toBe(true)
    expect(ask.odds).toBeLessThan(0.4)

    // The prose answers with the absence, not with an obedient NPC.
    const { result } = await play(state, `رو به ${name} می‌گویم سهمیه‌ام را پس بدهد.`)
    expect(result.reply.narration).not.toMatch(new RegExp(`${name} (می‌گوید|جواب)`))
    expect(result.reply.narration.length).toBeGreaterThan(40)
  })

  it('a neglected rifle jams in the hand, and the check earns its keep', async () => {
    const state = base()
    // The seed rifle is worn: sluggish, not yet jammed.
    const shot = assessAttempt(state, 'به سمت آسمان شلیک می‌کنم.')
    expect(shot.modifiers.some((modifier) => modifier.label.fa.includes('سنگین'))).toBe(true)

    // Left long enough, it fails outright — and the odds move with it.
    const failing = {
      ...state,
      inventory: state.inventory.map((item) => (item.id === 'g3' ? { ...item, wear: 72 } : item)),
    }
    const failingShot = assessAttempt(failing, 'به سمت آسمان شلیک می‌کنم.')
    expect(failingShot.modifiers.some((modifier) => modifier.label.fa.includes('گلنگدن'))).toBe(true)
    expect(failingShot.odds).toBeLessThan(shot.odds)

    const clean = {
      ...state,
      inventory: state.inventory.map((item) =>
        item.id === 'g3' ? { ...item, wear: 4, seen: { wear: 4, day: 1, time: '04:00' } } : item,
      ),
    }
    const cleanShot = assessAttempt(clean, 'به سمت آسمان شلیک می‌کنم.')
    expect(cleanShot.odds).toBeGreaterThan(shot.odds)
    expect(cleanShot.modifiers.some((modifier) => modifier.label.fa.includes('تمیز'))).toBe(true)

    // And the prose matches the mechanism: one shot, then it stops feeding.
    const { result } = await play(failing, 'شلیک می‌کنم.')
    expect(result.reply.narration).toContain('گلنگدن')
    expect(result.reply.narration).toContain('فشنگ بعدی در نمی‌آید')
  })

  it('inspecting gear is a turn of its own, and it changes what the player knows', async () => {
    const state = base()
    const before = state.inventory.find((item) => item.id === 'g3')!
    expect(before.seen).toBeUndefined()
    const { state: after, result } = await play(state, 'می‌خواهم تفنگ ژ۳ را باز کنم و ببینم چه وضعی دارد.')
    const rifle = after.inventory.find((item) => item.id === 'g3')!
    expect(rifle.seen).toBeDefined()
    expect(result.reply.narration).toMatch(/ژ۳|تفنگ/)
    // No percentage ever reaches the prose.
    expect(result.reply.narration).not.toMatch(/\d+\s*(%|از ۱۰۰)/)
  })
})
