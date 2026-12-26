import { describe, expect, it } from 'vitest'
import { balancedObject, coerceDelta, extractJsonObject, parseReply } from '../parse.ts'

describe('extractJsonObject', () => {
  it('reads a fenced json block', () => {
    const text = 'Here you go:\n```json\n{"narration":"hello"}\n```'
    expect(extractJsonObject(text)).toEqual({ narration: 'hello' })
  })

  it('reads bare json with prose around it', () => {
    const text = 'Sure. {"narration":"x","delta":{"vitals":{"mind":-2}}} thanks'
    const parsed = extractJsonObject(text) as { narration: string }
    expect(parsed.narration).toBe('x')
  })

  it('survives braces inside strings', () => {
    const text = '{"narration":"he said {not json} and left","delta":{}}'
    expect(extractJsonObject(text)).toEqual({ narration: 'he said {not json} and left', delta: {} })
  })

  it('returns undefined for plain prose', () => {
    expect(extractJsonObject('The corridor is empty.')).toBeUndefined()
  })
})

describe('balancedObject', () => {
  it('respects escaped quotes', () => {
    const text = '{"a":"he \\"said\\" {}","b":1}'
    expect(balancedObject(text, 0)).toBe(text)
  })
})

describe('coerceDelta', () => {
  it('clips vitals deltas to a sane per-turn range', () => {
    const delta = coerceDelta({ vitals: { health: -400, mind: 'x', thirst: 6 } })
    expect(delta?.vitals?.health).toBe(-25)
    expect(delta?.vitals?.mind).toBeUndefined()
    expect(delta?.vitals?.thirst).toBe(6)
  })

  it('normalises single-language locations', () => {
    const delta = coerceDelta({ scene: { place: 'East reservoir', threat: 9 } })
    expect(delta?.scene?.place).toEqual({ fa: 'East reservoir', en: 'East reservoir' })
    expect(delta?.scene?.threat).toBe(3)
  })

  it('drops malformed cards but keeps valid ones', () => {
    const delta = coerceDelta({
      cards: [
        { kind: 'say', title: { fa: 'سلام', en: 'Hello' } },
        { kind: 'do' },
        'nope',
      ],
    })
    expect(delta?.cards).toHaveLength(1)
    expect(delta?.cards?.[0]?.prompt.en).toBe('Hello')
    expect(delta?.cards?.[0]?.kind).toBe('say')
  })

  it('returns undefined when every field is unknown', () => {
    expect(coerceDelta({ nonsense: true, cards: 'no' })).toBeUndefined()
  })

  it('ignores non-object input', () => {
    expect(coerceDelta(null)).toBeUndefined()
    expect(coerceDelta([1, 2])).toBeUndefined()
  })
})

describe('parseReply', () => {
  it('reads narration + delta from the contract', () => {
    const reply = parseReply(
      '```json\n{"narration":"تو در تاریکی می‌مانی.","delta":{"vitals":{"stamina":-3},"cards":[{"id":"wait","kind":"observe","title":{"fa":"صبر","en":"Wait"},"description":{"fa":"صبر","en":"Wait"},"prompt":{"fa":"صبر می‌کنم","en":"I wait"}}]}}\n```',
    )
    expect(reply.narration).toContain('تاریکی')
    expect(reply.delta?.vitals?.stamina).toBe(-3)
    expect(reply.delta?.cards).toHaveLength(1)
  })

  it('falls back to prose instead of losing the turn', () => {
    const reply = parseReply('  The hall is silent. Something breathes.  ')
    expect(reply.narration).toBe('The hall is silent. Something breathes.')
    expect(reply.delta).toBeUndefined()
  })

  it('keeps an aside when the model supplies one', () => {
    const reply = parseReply(
      '{"narration":"x","aside":{"fa":"گرسنگی","en":"Hunger"}}',
    )
    expect(reply.aside?.en).toBe('Hunger')
  })
})
