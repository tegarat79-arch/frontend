/**
 * Defensive reply parsing.
 *
 * Narrators — and especially small/free models — answer with fenced JSON, JSON
 * with an apology in front of it, or plain prose. All three are acceptable: we
 * take the first parseable object, and treat everything else as narration-only
 * so the turn still lands.
 */

import { makeDecision } from './decisions.ts'
import type {
  ActionCard,
  Character,
  Decision,
  DecisionKind,
  GameDelta,
  GraphEdge,
  ItemRef,
  NarratorReply,
  Skill,
} from './types.ts'

const FACT_KINDS = ['clue', 'insight', 'promise', 'secret', 'fact'] as const
const FACT_STATUS = ['open', 'known', 'resolved'] as const
const EDGE_KINDS = ['involves', 'hints', 'opposes', 'owes', 'at', 'holds'] as const
const PRESENCE = ['present', 'offstage', 'gone'] as const
const DECISION_KINDS = [
  'helped',
  'harmed',
  'lied',
  'threatened',
  'ignored',
  'kept-promise',
  'broke-promise',
] as const

export function extractJsonObject(text: string): unknown | undefined {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  // A reply cut off by the token budget has an opening fence and no closing one.
  // Dropping the whole block loses the only copy of the prose, so keep the rest.
  const openFence = text.match(/```(?:json)?\s*([\s\S]+)$/i)
  const candidates = [fenced?.[1], openFence?.[1], text]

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

const normId = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24) || 'entry'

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
        ...(typeof raw.mergedInto === 'string' && raw.mergedInto !== raw.id
          ? { mergedInto: raw.mergedInto }
          : {}),
        ...(isRecord(raw.expires) &&
        typeof raw.expires.day === 'number' &&
        typeof raw.expires.time === 'string'
          ? { expires: { day: Math.max(1, Math.round(raw.expires.day)), time: raw.expires.time } }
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

  if (Array.isArray(value.facts)) {
    const facts = value.facts
      .filter(isRecord)
      .map((raw) => {
        const text = asLoc(raw.text)
        if (!text) return undefined
        const kind = FACT_KINDS.includes(raw.kind as (typeof FACT_KINDS)[number])
          ? (raw.kind as (typeof FACT_KINDS)[number])
          : 'clue'
        const status = FACT_STATUS.includes(raw.status as (typeof FACT_STATUS)[number])
          ? (raw.status as (typeof FACT_STATUS)[number])
          : 'open'
        return {
          id: asString(raw.id) ?? `fact-${normId(text.en)}`,
          text,
          kind,
          status,
          salience: typeof raw.salience === 'number' ? Math.max(0, Math.min(100, Math.round(raw.salience))) : 60,
          links: Array.isArray(raw.links)
            ? raw.links.filter((link): link is string => typeof link === 'string')
            : [],
          turn: 0,
          ...(raw.pinned === true ? { pinned: true } : {}),
        }
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    if (facts.length) delta.facts = facts
  }

  if (Array.isArray(value.resolveFacts)) {
    const ids = value.resolveFacts.filter((id): id is string => typeof id === 'string')
    if (ids.length) delta.resolveFacts = ids
  }

  if (Array.isArray(value.characters)) {
    const characters = value.characters
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => ({
        id: raw.id as string,
        ...(PRESENCE.includes(raw.presence as (typeof PRESENCE)[number])
          ? { presence: raw.presence as (typeof PRESENCE)[number] }
          : {}),
        ...(typeof raw.pull === 'number'
          ? { pull: Math.max(0, Math.min(100, Math.round(raw.pull))) }
          : {}),
        ...(typeof raw.agendaProgress === 'number'
          ? { agendaProgress: Math.max(0, Math.min(100, Math.round(raw.agendaProgress))) }
          : {}),
      }))
    if (characters.length) delta.characters = characters
  }

  if (Array.isArray(value.edges)) {
    const edges: GraphEdge[] = value.edges
      .filter(isRecord)
      .filter((raw) => typeof raw.from === 'string' && typeof raw.to === 'string')
      .map((raw) => ({
        from: raw.from as string,
        to: raw.to as string,
        kind: EDGE_KINDS.includes(raw.kind as (typeof EDGE_KINDS)[number])
          ? (raw.kind as (typeof EDGE_KINDS)[number])
          : ('hints' as const),
        ...(asLoc(raw.note) ? { note: asLoc(raw.note)! } : {}),
      }))
    if (edges.length) delta.edges = edges
  }

  if (Array.isArray(value.decisions)) {
    const decisions: Decision[] = value.decisions
      .filter(isRecord)
      .filter((raw) => typeof raw.characterId === 'string')
      .filter((raw) => DECISION_KINDS.includes(raw.kind as DecisionKind))
      .map((raw) => {
        const kind = raw.kind as DecisionKind
        const weight = Math.max(1, Math.min(3, Math.round(Number(raw.weight) || 2))) as 1 | 2 | 3
        const note = asLoc(raw.text)
        const turn = Math.max(0, Math.round(Number(raw.turn) || 0))
        return makeDecision({
          characterId: raw.characterId as string,
          kind,
          weight,
          turn,
          ...(note ? { text: note } : {}),
        })
      })
    if (decisions.length) delta.decisions = decisions
  }

  // People the world just made concrete. Without this branch a stranger the model
  // invented was dropped on the floor by the parser: the engine knows how to apply
  // `addCharacters`, but nothing survived to reach it.
  if (Array.isArray(value.addCharacters)) {
    const people: Character[] = value.addCharacters
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => {
        const name = asLoc(raw.name) ?? { fa: 'ناشناس', en: 'Unnamed' }
        const role = asLoc(raw.role) ?? { fa: 'آدمی از این‌جا', en: 'Someone from here' }
        const speech = asLoc(raw.speech) ?? {
          fa: 'کم‌حرف؛ جواب را با کار می‌دهد، نه با جمله.',
          en: 'Sparse. Answers with a movement, not a sentence.',
        }
        const drives = isRecord(raw.drives) ? raw.drives : {}
        const agendaRaw = isRecord(raw.agenda) ? raw.agenda : {}
        const id = raw.id as string
        return {
          id,
          name,
          nameKnown: raw.nameKnown === true,
          alive: raw.alive !== false,
          role,
          speech,
          drives: {
            want: asLoc(drives.want) ?? { fa: 'بفهمد تو چرا هنوز این‌جایی.', en: 'To work out why you are still here.' },
            fear: asLoc(drives.fear) ?? { fa: 'اینکه اسمش جایی برود که نباید.', en: 'That their name reaches somewhere it should not.' },
          },
          agenda: {
            id: asString(agendaRaw.id) ?? `agenda-${id}`,
            title:
              asLoc(agendaRaw.title) ??
              asLoc(agendaRaw.step) ?? { fa: 'کم‌کم نزدیک‌تر می‌شود.', en: 'Closing the distance, slowly.' },
            progress:
              typeof agendaRaw.progress === 'number'
                ? Math.max(0, Math.min(100, Math.round(agendaRaw.progress)))
                : typeof agendaRaw.pressure === 'number'
                  ? Math.max(0, Math.min(100, Math.round(agendaRaw.pressure)))
                  : 20,
            onComplete:
              asLoc(agendaRaw.onComplete) ?? { fa: 'به کاری که در سر داشت رسید.', en: 'They got what they were after.' },
            ...(typeof agendaRaw.targetId === 'string' ? { targetId: agendaRaw.targetId } : {}),
          },
          presence: PRESENCE.includes(raw.presence as (typeof PRESENCE)[number])
            ? (raw.presence as (typeof PRESENCE)[number])
            : 'present',
          proximity: ['here', 'near', 'far', 'unknown'].includes(String(raw.proximity))
            ? (raw.proximity as 'here' | 'near' | 'far' | 'unknown')
            : 'here',
          pull: typeof raw.pull === 'number' ? Math.max(0, Math.min(100, Math.round(raw.pull))) : 30,
        } satisfies Character
      })
    if (people.length) delta.addCharacters = people
  }

  // Competence earned on screen. The engine only lets a skill move through a
  // scene event, but if the parser drops the field the model never gets to say so.
  if (Array.isArray(value.skills)) {
    const skills: Skill[] = value.skills
      .filter(isRecord)
      .map((raw) => {
        const name = asLoc(raw.name)
        if (!name) return undefined
        return {
          id: asString(raw.id) ?? `skill-${normId(name.en)}`,
          name,
          level: Math.max(0, Math.min(20, Math.round(Number(raw.level) || 0))),
          practice: Math.max(0, Math.min(99, Math.round(Number(raw.practice) || 0))),
          evidence: asLoc(raw.evidence) ?? { fa: 'در صحنه', en: 'In the scene' },
        }
      })
      .filter((entry): entry is Skill => Boolean(entry))
    if (skills.length) delta.skills = skills
  }

  if (Array.isArray(value.inspections)) {
    const refs: ItemRef[] = value.inspections
      .filter(isRecord)
      .filter((raw) => typeof raw.id === 'string')
      .map((raw) => ({
        id: raw.id as string,
        ...(typeof raw.qty === 'number' ? { qty: Math.max(1, Math.round(raw.qty)) } : {}),
      }))
    if (refs.length) delta.inspections = refs
  }

  const cards = asCards(value.cards)
  if (cards) delta.cards = cards

  // The narrator's research desk: one short question, answered next turn.
  const chronicle = asString(value.chronicle)
  if (chronicle && chronicle.trim()) delta.chronicle = chronicle.trim().slice(0, 200)

  const lookup = asString(value.lookup)
  if (lookup && lookup.trim()) delta.lookup = lookup.trim().slice(0, 160)

  return Object.keys(delta).length ? delta : undefined
}

/**
 * The prose, with a broken payload cut off the end.
 *
 * Free models like to write the paragraph and then start the delta anyway — often
 * without a fence, often without closing it: `delta:` followed by half an object,
 * or a bare `"vitals": {...` and a few lines of scrambled keys. The whole reply
 * then parsed as nothing, and the fallback kept *everything*, so the player read
 * «دلتا» and a line of JSON under every scene. Prose is what comes before the
 * payload; the payload is never prose.
 */
export function stripTrailingPayload(raw: string): string {
  // Fenced blocks — including an unclosed one — are never part of the paragraph.
  let text = raw.replace(/```[\s\S]*?(```|$)/g, '\n')

  const lines = text.split('\n')
  const startsPayload = (line: string) =>
    /^\s*(?:[#>*_\-\s]*)(?:delta|Δ|دلتا)\b/i.test(line) ||
    /^\s*(?:[{[]\s*"?[a-zA-Z_]+"?\s*:|"[a-zA-Z_]+"\s*:)/.test(line)
  const cut = lines.findIndex(startsPayload)
  // `cut === 0` means the reply *begins* with a payload: there is no prose in it.
  if (cut === 0) return ''
  if (cut > 0) lines.length = cut

  // A trailing run of `key: value` scraps or bare punctuation is payload too.
  const isScrap = (line: string) =>
    /^\s*(?:"?[\w\u0600-\u06FF ]+"?\s*[:=]|[{}\[\],;]+\s*$)/.test(line)
  while (lines.length > 1 && (isScrap(lines[lines.length - 1] ?? '') || !(lines[lines.length - 1] ?? '').trim())) {
    if (!(lines[lines.length - 1] ?? '').trim() && lines.slice(0, -1).some((line) => line.trim())) {
      lines.pop()
      continue
    }
    if (isScrap(lines[lines.length - 1] ?? '')) {
      lines.pop()
      continue
    }
    break
  }

  return lines.join('\n').replace(/\s+$/, '').trim()
}

/**
 * The narration out of a reply that never finished.
 *
 * A model that runs out of budget mid-JSON leaves something like
 * `{"narration": "پشت بام مسجد، سارا …` — not parseable, and not prose either. The
 * paragraph is still there, in front of the cut, so it is read out by hand: the
 * string after `"narration":` up to its closing quote *or* the end of the reply.
 */
export function salvageNarration(raw: string): string | undefined {
  const key = /"narration"\s*:\s*"/.exec(raw) ?? /"text"\s*:\s*"/.exec(raw)
  if (!key) return undefined
  let index = key.index + key[0].length
  let out = ''
  while (index < raw.length) {
    const char = raw[index]!
    if (char === '\\') {
      const next = raw[index + 1]
      if (next === undefined) break
      out += next === 'n' ? '\n' : next === 't' ? '\t' : next
      index += 2
      continue
    }
    if (char === '"') break
    out += char
    index += 1
  }
  const text = out.trim()
  return text.length > 0 ? text : undefined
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
  // Not parseable, or parseable without prose: the paragraph may still be sitting
  // in a reply that was cut off mid-JSON.
  const salvaged = salvageNarration(raw)
  if (salvaged) return { narration: salvaged }
  // A JSON object that carried no narration is either an empty answer or the
  // scrap of a payload stuck under a real paragraph. If there is prose around it,
  // the prose is the turn; if there is nothing but the object, it is an empty one.
  if (isRecord(parsed)) return { narration: stripTrailingPayload(raw) }
  // Not the contract at all: keep the prose, never the payload glued under it.
  const plain = stripTrailingPayload(raw)
  return { narration: plain }
}
