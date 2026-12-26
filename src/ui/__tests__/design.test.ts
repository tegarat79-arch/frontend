/**
 * Parity with the default DeepSeek Harness UI.
 *
 * The extra surfaces Ravi adds (thread rail, action cards, sheets, the mind
 * sheet) must look like they belong to dsh, not like a skin on top of it. The
 * cheapest way to keep that honest is to pin the tokens: the values are captured
 * from the running dsh client into `docs/dsh-tokens.json`, and this test fails if
 * the stylesheet drifts away from them.
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../ravi.css', import.meta.url), 'utf8')
const captured = JSON.parse(
  readFileSync(new URL('../../../docs/dsh-tokens.json', import.meta.url), 'utf8'),
) as { tokens: Record<string, string>; deviations: string[] }

function declared(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  const body = css.slice(open + 1, close)
  const out: Record<string, string> = {}
  for (const line of body.split('\n')) {
    const match = /^\s*(--[a-z0-9-]+):\s*([^;]+);/.exec(line)
    if (match) out[match[1]!] = match[2]!.trim()
  }
  return out
}

describe('dsh design parity', () => {
  const root = declared(':root {')

  it('declares every captured dsh token with the captured value', () => {
    const missing: string[] = []
    const wrong: string[] = []
    for (const [token, value] of Object.entries(captured.tokens)) {
      if (!(token in root)) missing.push(token)
      else if (root[token] !== value) wrong.push(`${token}: ${root[token]} ≠ ${value}`)
    }
    expect(missing).toEqual([])
    expect(wrong).toEqual([])
  })

  it('maps its own surfaces onto those tokens instead of new colours', () => {
    for (const alias of ['--bg', '--bg-elev', '--bg-elev-2', '--line', '--line-soft', '--text', '--text-dim', '--muted', '--accent']) {
      expect(root[alias], alias).toMatch(/^var\(--dsh-/)
    }
    expect(root['--radius']).toBe('var(--dsh-radius-lg)')
  })

  it('leaves almost no raw colour literals in the component layer', () => {
    const afterRoot = css.slice(css.indexOf('}', css.indexOf(':root {')))
    const literals = afterRoot.match(/#[0-9a-fA-F]{3,8}|rgba?\([0-9., ]+\)/g) ?? []
    // Masks and one neutral step are allowed; anything more means a new palette
    // crept in. Raise this number only with a comment explaining the colour.
    expect(literals.length).toBeLessThanOrEqual(14)
  })

  it('records why the two deviations exist', () => {
    expect(captured.deviations.length).toBeGreaterThanOrEqual(2)
    expect(css).toContain('Vazirmatn')
    expect(root['--ember']).toBe('var(--dsh-amber-400)')
  })
})
