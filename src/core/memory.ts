/**
 * The fact ledger.
 *
 * A narrator forgets; a ledger does not. Every turn can contribute facts (clues,
 * insights, promises, secrets) and the prompt always receives the top slice by
 * salience, with pinned entries guaranteed. That is the whole trick behind
 * "important details are never forgotten": importance is a number in the save
 * file, not a hope about the context window.
 */

import { resolveLoc } from './loc.ts'
import type { Fact, GameState, Lang } from './types.ts'

const norm = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u200c\s]+/g, ' ')
    .replace(/[.;:،؛!?«»"'()]/g, '')
    .trim()

/** Identity of a fact is its meaning, not its id: the same sentence twice is one clue. */
export function factKey(fact: Fact): string {
  return `${fact.kind}:${norm(fact.text.en).slice(0, 90)}`
}

export function rememberFacts(state: GameState, incoming: Fact[]): GameState {
  if (!incoming.length) return state
  const seen = new Set(state.facts.map(factKey))
  const added: Fact[] = []
  for (const fact of incoming) {
    const key = factKey(fact)
    if (seen.has(key)) {
      // Same meaning: keep the higher salience and merge links instead of duplicating.
      const existing = state.facts.find((entry) => factKey(entry) === key)
      if (existing) {
        existing.salience = Math.max(existing.salience, fact.salience)
        existing.links = [...new Set([...existing.links, ...fact.links])]
        existing.pinned = existing.pinned || fact.pinned
        if (fact.status === 'resolved') existing.status = 'resolved'
      }
      continue
    }
    seen.add(key)
    added.push({
      ...fact,
      id: fact.id || `fact-${state.facts.length + added.length + 1}`,
      turn: state.turn,
      links: [...new Set(fact.links)],
      salience: Math.max(0, Math.min(100, fact.salience)),
    })
  }
  if (!added.length) return state
  return { ...state, facts: [...state.facts, ...added] }
}

export function resolveFactList(state: GameState, ids: string[]): GameState {
  if (!ids.length) return state
  const touched = state.facts.some((fact) => ids.includes(fact.id) && fact.status !== 'resolved')
  if (!touched) return state
  return {
    ...state,
    facts: state.facts.map((fact) =>
      ids.includes(fact.id)
        ? { ...fact, status: 'resolved', salience: Math.max(0, fact.salience - 40) }
        : fact,
    ),
  }
}

/**
 * Ranking: pinned first, then open before settled, then salience, then recency.
 * `limit` keeps the prompt bounded as a long session accumulates clues.
 */
export function rankedFacts(state: GameState, limit = 14): Fact[] {
  const sorted = [...state.facts]
    .sort((a, b) => {
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
      const openDiff = Number(b.status !== 'resolved') - Number(a.status !== 'resolved')
      if (openDiff !== 0) return openDiff
      if (b.salience !== a.salience) return b.salience - a.salience
      return b.turn - a.turn
    })
  // Pinned facts are permanent by contract: they are never pushed out by the
  // limit, even in a very long session. The limit applies to everything else.
  const pinned = sorted.filter((fact) => fact.pinned)
  const rest = sorted.filter((fact) => !fact.pinned).slice(0, Math.max(0, limit - pinned.length))
  return [...pinned, ...rest]
}

export function factDigest(state: GameState, lang: Lang, limit = 14): string {
  const facts = rankedFacts(state, limit)
  if (!facts.length) return 'LEDGER\n(nothing recorded yet)'
  const lines = facts.map((fact) => {
    const marks = [
      fact.pinned ? 'pinned' : '',
      fact.kind,
      fact.status,
      `salience ${fact.salience}`,
      fact.links.length ? `links: ${fact.links.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return `- ${fact.id} [${marks}] ${resolveLoc(fact.text, lang)}`
  })
  return `LEDGER (clues you must not forget; pinned entries are permanent)\n${lines.join('\n')}`
}

/** Facts worth surfacing in the Mind sheet: open and unresolved, most important first. */
export function openFacts(state: GameState, limit = 20): Fact[] {
  return rankedFacts(state, state.facts.length)
    .filter((fact) => fact.status !== 'resolved')
    .slice(0, limit)
}

export function makeFact(input: {
  id?: string
  text: { fa: string; en: string }
  kind: Fact['kind']
  salience?: number
  links?: string[]
  pinned?: boolean
  offscreen?: boolean
  /** The turn it was learned on. Facts made mid-session carry their own turn. */
  turn?: number
}): Fact {
  return {
    id: input.id ?? '',
    text: input.text,
    kind: input.kind,
    status: input.kind === 'insight' ? 'open' : 'known',
    salience: input.salience ?? 60,
    links: input.links ?? [],
    turn: input.turn ?? 0,
    ...(input.pinned ? { pinned: true } : {}),
    ...(input.offscreen ? { offscreen: true } : {}),
  }
}
