/**
 * `Loc` helpers live in their own module so engine, memory, agents and graph can
 * share them without importing each other in a cycle.
 */

import type { Loc } from './types.ts'

export function resolveLoc(loc: Loc | undefined, lang: 'fa' | 'en'): string {
  if (!loc) return ''
  return loc[lang] || loc.en || loc.fa
}

export function loc(fa: string, en: string): Loc {
  return { fa, en }
}

/** Both languages present, one of them may be a fallback. */
export function isBilingual(value: Loc | undefined): boolean {
  return Boolean(value?.fa && value?.en)
}
