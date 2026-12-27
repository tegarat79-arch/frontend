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

describe('a payload glued to the end of the prose', () => {
  /**
   * What the player saw: the paragraph, then «دلتا» and a few lines of scrambled
   * keys. Small free models start the delta and never close it, and the old
   * fallback kept the whole reply because none of it parsed.
   */
  it('cuts an unclosed delta block off the paragraph', () => {
    const reply = parseReply(
      'سقف چکه می‌کند و بوی گازوئیل تازه است.\n\nدلتا:\n  vitals: { health: -2, mind:',
    )
    expect(reply.narration).toBe('سقف چکه می‌کند و بوی گازوئیل تازه است.')
    expect(reply.narration).not.toContain('دلتا')
  })

  it('cuts a bare object of keys, fenced or not', () => {
    const bare = parseReply('در را هل می‌دهی.\n"vitals": {"stamina": -3}\n"cards": [')
    expect(bare.narration).toBe('در را هل می‌دهی.')
    const fenced = parseReply('در را هل می‌دهی.\n```json\n{"delta": {"cards": [')
    expect(fenced.narration).toBe('در را هل می‌دهی.')
  })

  it('leaves a clean paragraph alone', () => {
    const reply = parseReply('می‌ایستی.\n\nهیچ‌کس نمی‌آید.')
    expect(reply.narration).toBe('می‌ایستی.\n\nهیچ‌کس نمی‌آید.')
  })

  it('still takes narration out of a complete json answer', () => {
    const reply = parseReply('```json\n{"narration":"می‌ایستی.","delta":{}}\n```')
    expect(reply.narration).toBe('می‌ایستی.')
  })
})

describe('a reply that never finished', () => {
  /**
   * The live gateway answers the opening prompt inside a ```json fence and, with a
   * 900-token budget, stopped in the middle of the object. `JSON.parse` said no,
   * the payload cutter said "this starts with a payload, there is no prose", and the
   * app reported an empty scene — with the paragraph sitting right there.
   */
  const truncated = [
    '```json',
    '{',
    '  "narration": "پشت بام مسجد، سارا با لگسی که به کمر می‌بندد، ایستاده. صبح هنوز نرسیده.",',
    '  "delta": { "scene": { "time": "05:10"',
  ].join('\n')

  it('reads the paragraph out of a fenced object cut mid-string', () => {
    const reply = parseReply(truncated)
    expect(reply.narration).toContain('پشت بام مسجد')
    expect(reply.narration).not.toContain('"')
    expect(reply.narration).not.toContain('delta')
  })

  it('keeps escaped quotes and newlines in a salvaged paragraph', () => {
    const reply = parseReply('{"narration": "یک \\"خط\\" و یک\\nخط دیگر')
    expect(reply.narration).toBe('یک "خط" و یک\nخط دیگر')
  })

  it('still refuses a reply that is only a payload', () => {
    expect(parseReply('{"delta": {"scene": {"time": "05:10"}}}').narration).toBe('')
    expect(parseReply('{"scene": {"time": "05:10"}}').narration).toBe('')
  })

  it('reads a complete fenced object as the scene it is', () => {
    const reply = parseReply('```json\n{"narration": "باران می‌آید.", "delta": {"scene": {"time": "04:00"}}}\n```')
    expect(reply.narration).toBe('باران می‌آید.')
    expect(reply.delta?.scene?.time).toBe('04:00')
  })
})
