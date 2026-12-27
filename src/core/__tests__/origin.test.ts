/**
 * The origin form, and the narrator's right to invent.
 *
 * Two promises are under test: the five answers the player gives at the start are
 * *world state* (so the narrator keeps them true, and they survive a save), and
 * the world may be invented — concretely, on the record, and never at the cost of
 * knowledge the character has not earned.
 */

import { describe, expect, it } from 'vitest'
import { seedState } from '../content.ts'
import { improvBrief, improvSection, unknownReferences } from '../improv.ts'
import {
  applyOrigin,
  emptyOriginInput,
  isValidOrigin,
  makeOrigin,
  originDigest,
  unfilledFields,
} from '../origin.ts'
import { buildSystemPrompt } from '../prompt.ts'
import { exportSave, importSave } from '../persistence.ts'
import type { GameState } from '../types.ts'

const state = (): GameState => seedState('fa', 505)
const filled = {
  name: 'سارا',
  temperament: 'آرام حرف می‌زند، دیر عصبانی می‌شود، و وقتی دروغ می‌گوید بیشتر توضیح می‌دهد.',
  looks: 'لاغر، قد متوسط، جای سوختگی روی ساعد راست.',
  past: 'دو سال در انبار غربی کار می‌کرد تا وقتی که فهرست عوض شد.',
  context: 'برای پیدا کردن برادرش آمده و یک شب بیشتر وقت ندارد.',
}

describe('the origin form', () => {
  it('needs a name and nothing else', () => {
    expect(isValidOrigin(emptyOriginInput())).toBe(false)
    expect(isValidOrigin({ ...emptyOriginInput(), name: 'س' })).toBe(false)
    expect(isValidOrigin({ ...emptyOriginInput(), name: 'سارا' })).toBe(true)
  })

  it('keeps the answers in both languages and trims them', () => {
    const origin = makeOrigin({ ...filled, name: '  سارا  ' }, 1000)
    expect(origin.name).toBe('سارا')
    expect(origin.temperament.fa).toBe(origin.temperament.en)
    expect(origin.recordedAt).toBe(1000)
  })

  it('renames the player and leaves the opening scene standing', () => {
    const base = state()
    const next = applyOrigin(base, makeOrigin(filled))
    expect(next.player.name.fa).toBe('سارا')
    expect(next.player.name.en).toBe('سارا')
    expect(next.origin?.name).toBe('سارا')
    // The room the seed built is the first line, not a form letter saying who you
    // are: the name and body belong to the ORIGIN section the narrator reads.
    const before = base.log.find((entry) => entry.role === 'narrator')!
    const after = next.log.find((entry) => entry.role === 'narrator')!
    expect(after.text).toEqual(before.text)
    expect(originDigest(next, 'fa')).toContain('سارا')
    expect(originDigest(next, 'fa')).toContain('لاغر')
  })

  it('puts the player’s own starting point in front of the opening, not instead of it', () => {
    const base = state()
    const next = applyOrigin(
      base,
      makeOrigin({
        ...filled,
        start: 'سه شب است در زیرزمین متروک ایستگاه شرقی پنهان شده‌ام.',
      }),
    )
    const first = next.log.find((entry) => entry.role === 'narrator')!
    expect(first.text.fa.startsWith('سه شب است در زیرزمین')).toBe(true)
    // The hook of the composed opening survives: their sentence, then the room.
    const baseParagraphs = base.log[0]!.text.fa.split('\n\n')
    expect(first.text.fa).toContain(baseParagraphs[baseParagraphs.length - 1]!)
  })

  it('carries a free starting point into the prompt, and lets a place be recorded from it', () => {
    const withStart = applyOrigin(
      state(),
      makeOrigin({
        ...filled,
        start: 'سه شب است در زیرزمین متروک ایستگاه شرقی پنهان شده‌ام.',
        want: 'قوطی آب',
        fear: 'صدای موتور',
        keepsake: 'فندک برادرم',
      }),
    )
    const system = buildSystemPrompt(withStart, 'scene')
    expect(system).toContain('WHERE THEY BEGIN')
    expect(system).toContain('ایستگاه شرقی')
    expect(system).toContain('remember_place')
    expect(system).not.toContain('UNANSWERED')
  })

  it('hands the blanks to the narrator instead of refusing them', () => {
    const sparse = { name: 'سارا', temperament: 'آرام', looks: '', past: 'مهندس بودم', context: '', start: '' }
    expect(unfilledFields(sparse)).toEqual(['looks', 'context', 'want', 'fear', 'keepsake'])
    const system = buildSystemPrompt(applyOrigin(state(), makeOrigin(sparse)), 'scene')
    expect(system).toContain('UNANSWERED (the player left these to you)')
    expect(system).toContain('looks, context, want, fear, keepsake')
    expect(system).toContain('cannot be re-invented later')
  })

  it('lets a skipped form keep the default body', () => {
    const next = applyOrigin(state(), makeOrigin({ ...emptyOriginInput(), name: '' }))
    expect(next.player.name.fa).toBe('تو')
  })

  it('survives a save round-trip', () => {
    const next = applyOrigin(state(), makeOrigin(filled, 7))
    const restored = importSave(exportSave(next), 'fa')!
    expect(restored.origin).toEqual(next.origin)
    expect(restored.player.name.fa).toBe('سارا')
  })

  it('opens a save written before these systems existed', () => {
    const legacy = { ...state() } as Record<string, unknown>
    delete legacy.decisions
    delete legacy.origin
    delete legacy.cards
    const restored = importSave(JSON.stringify(legacy), 'fa')!
    expect(restored.decisions).toEqual([])
    expect(restored.cards).toEqual([])
    expect(restored.origin).toBeUndefined()
  })

  it('reaches the prompt as who the player is', () => {
    const withOrigin = applyOrigin(state(), makeOrigin(filled))
    const system = buildSystemPrompt(withOrigin, 'scene')
    expect(system).toContain('WHO THE PLAYER IS')
    expect(system).toContain('سارا')
    expect(system).toContain('never overrides STATE')

    const blank = buildSystemPrompt(state(), 'scene')
    expect(blank).not.toContain('WHO THE PLAYER IS')
    expect(originDigest(state())).toBe('')
  })
})

describe('the right to invent', () => {
  it('reads a pointing gesture at something the world has not defined', () => {
    expect(unknownReferences(state(), 'به آن مرد نگاه می‌کنم.')).toContain('مرد')
    expect(unknownReferences(state(), 'I look at the stranger.')).toContain('stranger')
  })

  it('does not treat the known cast or the scene as unknown', () => {
    const known = state()
    expect(unknownReferences(known, 'به میرا نگاه می‌کنم.')).toEqual([])
    expect(unknownReferences(known, `به ${known.scene.place.fa} نگاه می‌کنم.`)).toEqual([])
  })

  it('gives a pointed-at unknown a bigger budget', () => {
    const pointed = improvBrief(state(), 'آن در را باز می‌کنم.')
    const ordinary = improvBrief(state(), 'نگاه می‌کنم.')
    expect(pointed.unknown.length).toBeGreaterThan(0)
    expect(pointed.slots).toBeGreaterThanOrEqual(ordinary.slots)
    expect(pointed.directive.en).toContain('pointed at')
  })

  it('tells the narrator to record inventions, in the scene channel only', () => {
    const scene = buildSystemPrompt(state(), 'scene', undefined, 'آن در را باز می‌کنم.')
    const mind = buildSystemPrompt(state(), 'mind', undefined, 'آن در را باز می‌کنم.')
    expect(scene).toContain('IMPROV (the right to invent')
    expect(scene).toContain('will be contradicted by the ledger later')
    expect(scene).toContain('در')
    expect(mind).not.toContain('IMPROV (the right to invent')

    const section = improvSection(state(), 'آن مرد را نگاه می‌کنم.')
    expect(section).toContain('unknown references in the player')
    expect(section).toContain('مرد')
  })

  it('keeps invention and knowledge separate in the law itself', () => {
    const system = buildSystemPrompt(state())
    expect(system).toContain('Information vs. invention')
    expect(system).toContain('Knowledge: closed. World: yours.')
  })
})
