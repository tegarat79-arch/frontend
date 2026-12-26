/**
 * Decisions, and what they cost.
 *
 * Each character already carries their own drives and agenda; this module is the
 * other half — a ledger of what the player actually did *to them*, so a
 * relationship is the sum of remembered acts rather than a number the model
 * invents per scene. The model proposes decisions through the delta channel; the
 * ledger recomputes stance and trust from a fixed weight table, so trust can be
 * earned, spent, and lost deterministically.
 */

import { resolveLoc } from './loc.ts'
import type { Character, Decision, DecisionKind, GameState, Lang, Loc } from './types.ts'

/**
 * What a kind of act does to a person, before their own drives modulate it.
 * `stance` is how warm they are, `trust` is how much truth they hand over.
 */
export const DECISION_WEIGHT: Record<DecisionKind, { stance: number; trust: number; label: Loc }> = {
  helped: { stance: 7, trust: 5, label: { fa: 'کمک کردی', en: 'helped them' } },
  'kept-promise': { stance: 9, trust: 8, label: { fa: 'قولت را نگه داشتی', en: 'kept your promise' } },
  'broke-promise': { stance: -11, trust: -14, label: { fa: 'قولت را شکستی', en: 'broke your promise' } },
  lied: { stance: -6, trust: -14, label: { fa: 'دروغ گفتی', en: 'lied to them' } },
  threatened: { stance: -9, trust: -7, label: { fa: 'تهدیدشان کردی', en: 'threatened them' } },
  harmed: { stance: -14, trust: -10, label: { fa: 'به آن‌ها آسیب زدی', en: 'hurt them' } },
  ignored: { stance: -4, trust: -6, label: { fa: 'نادیده‌شان گرفتی', en: 'left them hanging' } },
}

const clamp = (value: number): number => Math.max(-100, Math.min(100, Math.round(value)))

/**
 * Their own logic: an act that serves what they want lands harder, and an act
 * that walks into what they fear lands harder still — in the other direction.
 */
export function decisionImpact(character: Character | undefined, kind: DecisionKind, weight: number): {
  stance: number
  trust: number
} {
  const base = DECISION_WEIGHT[kind]
  const scale = Math.max(1, Math.min(3, weight)) / 2 + 0.5 // 1, 1.5, 2
  let stance = base.stance * scale
  let trust = base.trust * scale

  if (!character) return { stance: clampEdge(stance), trust: clampEdge(trust) }

  const driveText = (character.drives.want.fa + ' ' + character.drives.want.en).toLowerCase()
  const fearText = (character.drives.fear.fa + ' ' + character.drives.fear.en).toLowerCase()
  const actText = kind === 'helped' ? 'safe' : kind === 'threatened' || kind === 'harmed' ? 'hurt' : ''

  // Serving their want is worth more than the act itself.
  if (kind === 'helped' || kind === 'kept-promise') {
    if (/آب|water|food|غذا|save|نجات/.test(driveText)) stance += 2
    if (/respect|احترام|truth|راست/.test(driveText)) trust += 2
  }
  // A threat that lands on what they fear works twice as hard.
  if (actText === 'hurt' && /تنها|alone|مرگ|death|از دست|loss/.test(fearText)) trust -= 2

  return { stance: clampEdge(stance), trust: clampEdge(trust) }
}

function clampEdge(value: number): number {
  return Math.max(-30, Math.min(30, Math.round(value * 10) / 10))
}

export function decisionId(characterId: string, kind: DecisionKind, turn: number): string {
  return `d-${characterId}-${kind}-${turn}`
}

export function makeDecision(input: {
  characterId: string
  kind: DecisionKind
  weight?: number
  text?: Loc
  turn: number
}): Decision {
  const weight = Math.max(1, Math.min(3, Math.round(input.weight ?? 2))) as 1 | 2 | 3
  return {
    id: decisionId(input.characterId, input.kind, input.turn),
    characterId: input.characterId,
    kind: input.kind,
    weight,
    text: input.text ?? DECISION_WEIGHT[input.kind].label,
    turn: input.turn,
  }
}

/**
 * Record acts and let them move stance/trust. Idempotent per turn+kind+person, so
 * a model that repeats itself in one delta cannot double-charge the relationship.
 */
export function recordDecisions(state: GameState, incoming: Decision[]): GameState {
  if (!incoming.length) return state
  const decisions = [...state.decisions]
  const relations = state.relations.map((relation) => ({ ...relation }))

  for (const decision of incoming) {
    if (!decision.characterId) continue
    if (!(decision.kind in DECISION_WEIGHT)) continue
    const exists = decisions.some(
      (entry) =>
        entry.characterId === decision.characterId &&
        entry.kind === decision.kind &&
        entry.turn === decision.turn,
    )
    if (exists) continue

    const character = state.characters.find((entry) => entry.id === decision.characterId)
    const impact = decisionImpact(character, decision.kind, decision.weight)
    decisions.push(decision)

    const current = relations.find((relation) => relation.id === decision.characterId)
    if (current) {
      const index = relations.indexOf(current)
      relations[index] = {
        ...current,
        stance: clamp(current.stance + impact.stance),
        trust: clamp(current.trust + impact.trust),
        note: decision.text,
      }
    } else if (character) {
      relations.push({
        id: character.id,
        name: character.name,
        kind: 'person',
        stance: clamp(impact.stance),
        trust: clamp(impact.trust),
        note: decision.text,
      })
    }
  }

  return { ...state, decisions, relations }
}

/** The acts that shaped one relationship, newest first. */
export function decisionsAbout(state: GameState, characterId: string, limit = 6): Decision[] {
  return state.decisions
    .filter((decision) => decision.characterId === characterId)
    .slice(-limit)
    .reverse()
}

export interface RelationshipSummary {
  id: string
  stance: number
  trust: number
  acts: number
}

export function relationshipSummary(state: GameState): RelationshipSummary[] {
  return state.relations
    .map((relation) => ({
      id: relation.id,
      stance: relation.stance,
      trust: relation.trust,
      acts: state.decisions.filter((decision) => decision.characterId === relation.id).length,
    }))
    .sort((a, b) => b.acts - a.acts)
}

/**
 * The prompt view: who is in the room, what they want, and what you did to them.
 * This is what stops a character from being friendly to someone who robbed them
 * two turns ago.
 */
export function decisionDigest(state: GameState, lang: Lang): string {
  const present = state.characters.filter((character) => character.presence !== 'gone')
  if (!present.length) return ''

  return present
    .map((character) => {
      const relation = state.relations.find((entry) => entry.id === character.id)
      const acts = decisionsAbout(state, character.id, 4)
      const actLine = acts.length
        ? acts
            .map(
              (decision) =>
                `t${decision.turn} ${resolveLoc(DECISION_WEIGHT[decision.kind].label, lang)}` +
                (decision.weight > 2 ? ' (heavily)' : ''),
            )
            .join('; ')
        : 'no history yet'
      return `- ${character.id} · stance ${relation?.stance ?? 0} · trust ${relation?.trust ?? 0} · wants: ${character.drives.want.en} · fears: ${character.drives.fear.en} · acts: ${actLine}`
    })
    .join('\n')
}

/** One line for the rail / mind sheet, in the player's language. */
export function relationshipLine(state: GameState, characterId: string, lang: Lang): string {
  const relation = state.relations.find((entry) => entry.id === characterId)
  if (!relation) return lang === 'fa' ? 'ناشناس' : 'unknown'
  const acts = decisionsAbout(state, characterId, 1)[0]
  const stanceWord =
    relation.stance >= 55
      ? lang === 'fa' ? 'نزدیک' : 'close'
      : relation.stance >= 20
        ? lang === 'fa' ? 'مهربان' : 'warm'
        : relation.stance > -20
          ? lang === 'fa' ? 'بی‌طرف' : 'neutral'
          : relation.stance > -55
            ? lang === 'fa' ? 'سرد' : 'cold'
            : lang === 'fa' ? 'دشمن' : 'hostile'
  const last = acts ? `${lang === 'fa' ? 'آخرین کار' : 'last act'}: ${resolveLoc(acts.text, lang)}` : ''
  return `${stanceWord} · ${relation.trust >= 0 ? '+' : ''}${relation.trust}${last ? ` · ${last}` : ''}`
}
