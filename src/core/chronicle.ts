/**
 * The long memory of a session.
 *
 * A context window is not a memory. Six recent entries and fourteen ranked facts
 * keep a turn affordable, but they also mean that by turn 200 the beginning of
 * the story has quietly fallen out of the prompt — and a narrator that has
 * forgotten the first night cannot stay consistent with it.
 *
 * So the engine keeps a chronicle: one compact line per turn, written by the
 * narrator when it can (`delta.chronicle`) and by the engine when it cannot. The
 * prompt receives the *opening* lines in full and then the most recent ones, so
 * the session has both a beginning and a now. The middle is summarised by the
 * ledger (what survived) rather than by prose.
 *
 * Stored entries are capped; what is dropped is the middle, never the start.
 */

import type { ChronicleEntry, GameState, Lang, Loc } from './types.ts'

/** How many lines are kept on disk. */
export const CHRONICLE_KEEP = 48
/** How many opening lines are always sent to the narrator. */
export const OPENING_LINES = 8
/** How many recent lines follow them. */
export const RECENT_LINES = 10

const OUTCOME_WORD: Record<string, Loc> = {
  success: { fa: 'به انجام رسید', en: 'it worked' },
  partial: { fa: 'نیمه‌کاره ماند', en: 'it half worked' },
  failure: { fa: 'نشد', en: 'it did not happen' },
}

export function chronicleLine(
  action: string,
  outcome: 'success' | 'partial' | 'failure' | undefined,
  written?: string,
): Loc {
  const clean = written?.replace(/\s+/g, ' ').trim().slice(0, 200)
  if (clean) return { fa: clean, en: clean }
  const act = action.replace(/\s+/g, ' ').trim().slice(0, 90)
  const verdict = OUTCOME_WORD[outcome ?? 'success'] ?? OUTCOME_WORD.success!
  return {
    fa: `${act} — ${verdict.fa}.`,
    en: `${act} — ${verdict.en}.`,
  }
}

export function rememberTurn(
  state: GameState,
  action: string,
  outcome: 'success' | 'partial' | 'failure' | undefined,
  written?: string,
): GameState {
  const text = chronicleLine(action, outcome, written)
  const entry: ChronicleEntry = { turn: state.turn, text }
  const kept = [...(state.chronicle ?? []), entry]
  // Drop from the middle: the opening stays, the tail stays.
  const trimmed =
    kept.length <= CHRONICLE_KEEP
      ? kept
      : [...kept.slice(0, OPENING_LINES), ...kept.slice(kept.length - (CHRONICLE_KEEP - OPENING_LINES))]
  return { ...state, chronicle: trimmed }
}

export function chronicleDigest(state: GameState, lang: Lang): string {
  const all = state.chronicle ?? []
  if (all.length < 2) return ''
  const opening = all.slice(0, OPENING_LINES)
  const recent = all.slice(-RECENT_LINES)
  const overlap = opening.length + recent.length >= all.length
  const line = (entry: ChronicleEntry) => `- [t${entry.turn}] ${entry.text[lang]}`
  const body = [
    'HOW IT STARTED (the first turns of this session — still true, still binding)',
    ...opening.map(line),
    overlap ? '' : `… ${all.length - OPENING_LINES - RECENT_LINES} turns summarised by the LEDGER …`,
    ...(overlap ? [] : ['LATELY', ...recent.map(line)]),
  ]
    .filter(Boolean)
    .join('\n')
  return `CHRONICLE\n${body}\n- the chronicle is history, not permission: it says what already happened. Use it to stay consistent with the beginning of the session, and never re-narrate a line it already contains.`
}
