/**
 * ravi — core domain types.
 *
 * Every field here is part of the *persisted* game state, so the shapes stay
 * deliberately flat and JSON-serialisable. Anything the model may change flows
 * through `GameDelta` (see below) rather than through free-form mutation, which
 * is what keeps a long session auditable and testable.
 */

export type Lang = 'fa' | 'en'

/** A string that exists in both UI languages. Scenario content uses this. */
export interface Loc {
  fa: string
  en: string
}

export type Severity = 'good' | 'info' | 'warn' | 'bad'

export type ItemCategory = 'tool' | 'weapon' | 'food' | 'med' | 'doc' | 'misc'

export interface Item {
  id: string
  name: Loc
  qty: number
  category: ItemCategory
  /** 0..100 — worn gear degrades instead of vanishing. */
  condition?: number
  note?: Loc
}

export interface Condition {
  id: string
  title: Loc
  note?: Loc
  severity: Severity
  /** Remaining turns, when the condition is temporary. */
  turns?: number
}

export type RelationKind = 'person' | 'faction'

export interface Relation {
  id: string
  name: Loc
  kind: RelationKind
  /** -100 (hostile) .. 100 (loyal). */
  stance: number
  /** -100 .. 100 — how much they tell you the truth. */
  trust: number
  note?: Loc
}

export type MissionKind = 'mission' | 'event'
export type MissionStatus = 'open' | 'active' | 'done' | 'failed'

export interface MissionStep {
  id: string
  title: Loc
  done: boolean
}

export interface Mission {
  id: string
  kind: MissionKind
  title: Loc
  summary: Loc
  status: MissionStatus
  /** 0..3 — how loudly this thread pulls at the player. */
  urgency: 0 | 1 | 2 | 3
  place?: Loc
  steps?: MissionStep[]
  /** What happens if nobody acts. Shown in the tooltip. */
  stake?: Loc
}

export type ActionKind = 'say' | 'do' | 'move' | 'use' | 'observe'

export interface ActionCard {
  id: string
  kind: ActionKind
  title: Loc
  description: Loc
  /** Text sent to the narrator when the card is chosen. */
  prompt: Loc
  /** Short cost hint, e.g. "۲ ساعت" / "2h". */
  cost?: Loc
}

export interface NarrativeEntry {
  id: string
  role: 'narrator' | 'player' | 'system'
  text: Loc
  day: number
  time: string
  place: Loc
  /** Free-form tags used for filtering the thread later. */
  tags?: string[]
}

export interface Vitals {
  /** 0..100 */
  health: number
  /** 0..100 */
  mind: number
  /** 0..100 */
  stamina: number
  /** 0..100 — 100 means starving. */
  hunger: number
  /** 0..100 — 100 means parched. */
  thirst: number
}

export interface Scene {
  day: number
  /** 24h clock string, e.g. "03:40". */
  time: string
  place: Loc
  weather?: Loc
  /** 0..3 — proximity of immediate danger. */
  threat: 0 | 1 | 2 | 3
}

export interface Player {
  name: Loc
  vitals: Vitals
  conditions: Condition[]
}

export interface GameState {
  version: 1
  lang: Lang
  scene: Scene
  player: Player
  inventory: Item[]
  relations: Relation[]
  missions: Mission[]
  cards: ActionCard[]
  log: NarrativeEntry[]
  /** Completed narrator exchanges; drives pacing and fatigue. */
  turn: number
  /** Seed for the offline narrator so a session is reproducible. */
  seed: number
}

/* ------------------------------------------------------------------ *
 * Model protocol
 * ------------------------------------------------------------------ */

export interface VitalDelta {
  health?: number
  mind?: number
  stamina?: number
  hunger?: number
  thirst?: number
}

export interface ItemRef {
  id: string
  qty?: number
}

export interface RelationDelta {
  id: string
  stance?: number
  trust?: number
  note?: Loc
}

export interface MissionPatch {
  id: string
  status?: MissionStatus
  urgency?: 0 | 1 | 2 | 3
  summary?: Loc
  stepDone?: string[]
}

/**
 * The only thing the narrator is allowed to change. Every field is optional so
 * a model reply may omit whole sections; unknown ids are ignored by the reducer
 * instead of throwing.
 */
export interface GameDelta {
  scene?: Partial<Pick<Scene, 'day' | 'time' | 'place' | 'weather' | 'threat'>>
  vitals?: VitalDelta
  addConditions?: Condition[]
  removeConditions?: string[]
  addItems?: Item[]
  removeItems?: ItemRef[]
  relations?: RelationDelta[]
  missions?: MissionPatch[]
  addMissions?: Mission[]
  cards?: ActionCard[]
}

export interface NarratorReply {
  /** Second-person prose in the active language. */
  narration: string
  delta?: GameDelta
  /** Optional one-line system notice shown inside the thread. */
  aside?: Loc
}

/** A model request assembled by the core and sent through a transport. */
export interface TurnRequest {
  state: GameState
  /** What the player just did or said, in the active language. */
  input: string
  /** Card that produced the input, when there was one. */
  card?: ActionCard
  system: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  lang: Lang
}

export interface TurnResult {
  reply: NarratorReply
  /** 'model' when the narrator answered, 'offline' for the deterministic engine. */
  source: 'model' | 'offline'
  /** Set when a model transport failed and the offline narrator took over. */
  fallbackReason?: string
}
