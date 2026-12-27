/**
 * The narrator this build ships (Nemotron 3.5 Super VL) splices fragments of other
 * scripts into Persian words. These tests are the live reply that made the repair
 * necessary, kept as a fixture so it can never come back unnoticed.
 */

import { describe, expect, it } from 'vitest'
import { repairScript } from '../script.ts'

const leaked =
  'تو پشت بام مسجد هستی. آفتاب صبح روی باطنی آجرها می-ciocchiد و گَرمی‌شان به کف‌های ' +
  'پاتوهای لاغرت می‌رسد. در المسجد بسته است و راه بر downward به زیر بام، بسته است. ' +
  '도시 خالی است و तुम نمی‌دانی کجا بروی. بام دشت و شهر را می‌بیند (Drawing).'

describe('repairScript', () => {
  it('cuts a foreign cluster out of a Persian word and leaves the word whole', () => {
    const repaired = repairScript(leaked, 'fa')
    expect(repaired).toContain('آجرها مید و')
    expect(repaired).not.toMatch(/ciocchi/)
  })

  it('drops a leaked word, and the spacing it left behind', () => {
    const repaired = repairScript(leaked, 'fa')
    expect(repaired).not.toMatch(/downward|Drawing/)
    expect(repaired).not.toMatch(/\s{2,}/)
    expect(repaired).not.toMatch(/\s+[،؛؟!.]/)
    expect(repaired).not.toMatch(/[()]/)
  })

  it('clears every other script the model mixed in', () => {
    const repaired = repairScript(leaked, 'fa')
    expect(repaired).not.toMatch(/[\u0400-\u04FF\u0900-\u0D7F\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]/)
    // The story is still there: the same opening, the same closing full stop.
    expect(repaired.startsWith('تو پشت بام مسجد هستی.')).toBe(true)
    expect(repaired.endsWith('می‌بیند.')).toBe(true)
  })

  it('never touches text that is already clean, or a language that is not Persian', () => {
    expect(repairScript('بام مسجد، باد و باران.', 'fa')).toBe('بام مسجد، باد و باران.')
    expect(repairScript('A roof at dawn, the mosque behind you.', 'en')).toBe(
      'A roof at dawn, the mosque behind you.',
    )
  })

  it('keeps digits and punctuation inside a Persian sentence', () => {
    expect(repairScript('ساعت ۵:۴۰ است و کسی نیست!', 'fa')).toBe('ساعت ۵:۴۰ است و کسی نیست!')
  })
})
