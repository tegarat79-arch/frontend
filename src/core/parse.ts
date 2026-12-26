/**
 * Defensive reply parsing.
 *
 * Narrators — and especially small/free models — answer with fenced JSON, JSON
 * with an apology in front of it, or plain prose. All three are acceptable: we
 * take the first parseable object, and treat everything else as narration-only
 * so the turn still lands.
 */

import type { ActionCard, GameDelta, NarratorReply } from './types.ts'

export function extractJsonObject(text: string): unknown | undefined {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidates = [fenced?.[1], text]

  for (const candidate of candidates) {
    if (!candidate) continue
    const trimmed = candidate.trim()
    if (trimmed.startsWith('{')) {
      const parsed = tryParse(trimmed)
      if (parsed !== undefined) return parsed
    }
    const start = candidate.indexOf('{')
    if (start === -1) continue
    const slice = balancedObject(candidate, start)
    if (!slice) continue
    const parsed = tryParse(slice)
    if (parsed !== undefined) return parsed
  }
  return undefined
}

function tryParse(text: string): unknown | undefined {
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' ? value : undefined
  } catch {
    return undefined
  }
}

/** Scan from `start` to the matching closing brace, ignoring braces in strings. */
export function balancedObject(text: string, start: number): string | undefined {
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return text.slice(start, index + 1)
    }
  }
  return undefined
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

function asLoc(value: unknown): { fa: string; en: string } | undefined {
  if (typeof value === 'string') return { fa: value, en: value }
  if (!isRecord(value)) return undefined
  const fa = asString(value.fa) ?? asString(value.en)
  const en = asString(value.en) ?? asString(value.fa)
  if (!fa || !en) return undefined
  return { fa, en }
}

function asCards(value: unknown): ActionCard[] | undefined {
  if (!Array.isArray(value)) return undefined
  const cards: ActionCard[] = []
  for (const raw of value.slice(0, 6)) {
    if (!isRecord(raw)) continue
    const title = asLoc(raw.title)
    if (!title) continue
    const kind = ['say', 'do', 'move', 'use', 'observe'].includes(String(raw.kind))
      ? (raw.kind as ActionCard['kind'])
      : 'do'
    const description = asLoc(raw.description) ?? title
    const prompt = asLoc(raw.prompt) ?? title
    const cost = asLoc(raw.cost)
    cards.push({
      id: asString(raw.id) ?? `card-${cards.length + 1}`,
      kind,
      title,
      description,
      prompt,
      ...(cost ? { cost } : {}),
    })
  }
  return cards.length ? cards : undefined
}

/** Keep only the delta keys we understand; drop anything else silently. */
export function coerceDelta(value: unknown): GameDelta | undefined {
  if (!isRecord(value)) return undefined
  const delta: GameDelta = {}

  if (isRecord(value.scene)) {
    const scene: GameDelta['scene'] = {}
    if (typeof value.scene.day === 'number') scene.day = Math.max(1, Math.round(value.scene.day))
    if (asString(value.scene.time)) scene.time = asString(value.scene.time)
    const place = asLoc(value.scene.place)
    if (place) scene.place = place
    const weather = asLoc(value.scene.weather)
    if (weather) scene.weather = weather
    if (typeof value.scene.threat === 'number') {
      scene.threat = Math.max(0, Math.min(3, Math.round(value.scene.threat))) as 0 | 1 | 2 | 3
    }
    if (Object.keys(scene).length) delta.scene = scene
  }

  if (isRecord(value.vitals)) {
    const vitals: NonNullable<GameDelta['vitals']> = {}
    for (const key of ['health', 'mind', 'stamina', 'hunger', 'thirst'] as const) {
      const change = value.vitals[key]
      if (typeof change === 'number' && Number.isFinite(change)) {
        vitals[key] = Math.max(-25, Math.min(25, change))
      }
    }
    if (Object.keys(vitals).length) delta.vitals = vitals
  }

  if (Array.isArray(value.addConditions)) {
    const conditions = value.addConditions
      .filter(isRecord)
      .map((raw) => {
        const title = asLoc(raw.title)
        if (!title) return undefined
        const severity = ['good', 'info', 'warn', 'bad'].includes(String(raw.severity))
          ? (raw.severity as 'good' | 'info' | 'warn' | 'bad')
          : 'info'
        const note = asLoc(raw.note)
        return {
          id: asString(raw.id) ?? `cond-${title.en.slice(0, 12)}`,
          title,
          severity,
          ...(note ? { note } : {}),
          ...(typeof raw.turns === 'number' ? { turns: Math.max(1, Math.round(raw.turns)) } : {}),
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    if (conditions.length) delta.addConditions = conditions
  }

  if (Array.isArray(value.removeConditions)) {
    const ids = value.removeConditions.filter((id): id is string => typeof id === 'string')
    if (ids.length) delta.removeConditions = ids
  }

  if (Array.isArray(value.addItems)) {
    const items = value.addItems
      .filter(isRecord)
      .map((raw) => {
        const name = asLoc(raw.name)
        if (!name) return undefined
        const category = ['tool', 'weapon', 'food', 'med', 'doc', 'misc'].includes(String(raw.category))
          ? (raw.category as 'tool' | 'weapon' | 'food' | 'med' | 'doc' | 'misc')
          : 'misc'
        const note = asLoc(raw.note)
        return {
          id: asString(raw.id) ?? `item-${name.en.toLowerCase().replace(/\W+/g, '-').slice(0, 20)}`,
          name,
          qty: typeof raw.qty === 'number' ? Math.max(1, Math.round(raw.qty)) : 1,
          category,
          ...(typeof raw.condition === 'number'
            ? { condition: Math.max(0, Math.min(100, Math.round(raw.condition))) }
            : {}),
          ...(note ? { note } : {}),
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    if (items.length) delta.addItems = items
  }

  if (Array.isArray(value.removeItems)) {
    const refs = value.removeItems
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => ({
        id: raw.id as string,
        ...(typeof raw.qty === 'number' ? { qty: Math.max(1, Math.round(raw.qty)) } : {}),
      }))
    if (refs.length) delta.removeItems = refs
  }

  if (Array.isArray(value.relations)) {
    const relations = value.relations
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => {
        const note = asLoc(raw.note)
        return {
          id: raw.id as string,
          ...(typeof raw.stance === 'number' ? { stance: Math.round(raw.stance) } : {}),
          ...(typeof raw.trust === 'number' ? { trust: Math.round(raw.trust) } : {}),
          ...(note ? { note } : {}),
        }
      })
    if (relations.length) delta.relations = relations
  }

  if (Array.isArray(value.missions)) {
    const missions = value.missions
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => ({
        id: raw.id as string,
        ...(['open', 'active', 'done', 'failed'].includes(String(raw.status))
          ? { status: raw.status as 'open' | 'active' | 'done' | 'failed' }
          : {}),
        ...(typeof raw.urgency === 'number'
          ? { urgency: Math.max(0, Math.min(3, Math.round(raw.urgency))) as 0 | 1 | 2 | 3 }
          : {}),
        ...(asLoc(raw.summary) ? { summary: asLoc(raw.summary)! } : {}),
        ...(Array.isArray(raw.stepDone)
          ? { stepDone: raw.stepDone.filter((id): id is string => typeof id === 'string') }
          : {}),
      }))
    if (missions.length) delta.missions = missions
  }

  if (Array.isArray(value.addMissions)) {
    const added = value.addMissions
      .filter(isRecord)
      .map((raw) => {
        const title = asLoc(raw.title)
        const summary = asLoc(raw.summary)
        if (!title || !summary) return undefined
        return {
          id: asString(raw.id) ?? `thread-${title.en.toLowerCase().replace(/\W+/g, '-').slice(0, 20)}`,
          kind: raw.kind === 'mission' ? ('mission' as const) : ('event' as const),
          title,
          summary,
          status: ['open', 'active', 'done', 'failed'].includes(String(raw.status))
            ? (raw.status as 'open' | 'active' | 'done' | 'failed')
            : ('open' as const),
          urgency: typeof raw.urgency === 'number'
            ? (Math.max(0, Math.min(3, Math.round(raw.urgency))) as 0 | 1 | 2 | 3)
            : (1 as const),
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    if (added.length) delta.addMissions = added
  }

  const cards = asCards(value.cards)
  if (cards) delta.cards = cards

  return Object.keys(delta).length ? delta : undefined
}

export function parseReply(raw: string): NarratorReply {
  const parsed = extractJsonObject(raw)
  if (isRecord(parsed)) {
    const narration = asString(parsed.narration) ?? asString(parsed.text)
    if (narration) {
      const aside = asLoc(parsed.aside)
      const delta = coerceDelta(parsed.delta)
      return { narration, ...(delta ? { delta } : {}), ...(aside ? { aside } : {}) }
    }
  }
  // Not the contract: keep whatever prose came back rather than losing a turn.
  const plain = raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^\s*\{[\s\S]*\}\s*$/, '')
    .trim()
  return { narration: plain || raw.trim() }
}
