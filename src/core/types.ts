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

/**
 * Gear is not a number on a bar.
 *
 * `wear` is the hidden physical truth (0 = new, 100 = finished) and is never
 * rendered: the player only ever sees what they have actually looked at, which
 * is `seen`. That is the whole point — a pistol carried all week through damp
 * ash is not "at 61%", it is *unchecked*, and the moment you strip it you learn
 * what the damp did to it.
 */
export interface Item {
  id: string
  name: Loc
  qty: number
  category: ItemCategory
  /** Hidden: 0 (new) .. 100 (finished). Never shown, never narrated as a digit. */
  wear?: number
  /** The last state the player actually got eyes/hands on, and when. */
  seen?: { wear: number; day: number; time: string }
  /** Entry in the gear catalogue: how this specific thing behaves. */
  model?: string
  note?: Loc
}

/** A consequence the world is still carrying: sound, a trace, a witness. */
export type RippleKind = 'sound' | 'trace' | 'witness' | 'absence'

export interface Ripple {
  id: string
  kind: RippleKind
  text: Loc
  /** 0..100 — how far it travelled. */
  loudness: number
  turn: number
  /** Turns left before it stops being "live" and becomes ledger history. */
  ttl: number
  place?: Loc
}

/** A development the player did not cause and may never see directly. */
export interface OffscreenBeat {
  id: string
  turn: number
  text: Loc
}

/** A place the player has been, or heard named, with what they know of it. */
export interface PlaceEntry {
  id: string
  name: Loc
  note: Loc
  day: number
  time: string
}

/**
 * The part of the state that belongs to the world rather than to the player:
 * how awake the block is, what it is still carrying, and what has been happening
 * while nobody looked.
 */
export interface WorldState {
  /** 0..100 — how much attention the player's actions have earned. */
  attention: number
  ripples: Ripple[]
  beats: OffscreenBeat[]
  /** Places visited or named, newest last; the status sheet lists them. */
  places: PlaceEntry[]
}

/**
 * A competence the character actually has, and how it was earned. Levels are
 * coarse on purpose: 0 means "an ordinary person", 3 means "this is your trade".
 * The beginner premium is real — a professional job without the training fails
 * for a specific reason, not because the dice were unkind.
 */
export interface Skill {
  id: string
  name: Loc
  /** 0 (untrained) .. 5 (master) */
  level: number
  /** 0..99 — progress toward the next level, earned by practising on screen. */
  practice: number
  /** Where the training came from: the origin form, or a turn that taught it. */
  evidence: Loc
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
/**
 * A thread never silently disappears: it merges into another one, it expires on
 * a clock, or it resolves. The rail keeps every ended state visible.
 */
export type MissionStatus = 'open' | 'active' | 'merged' | 'done' | 'failed' | 'expired'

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
  /** Where this thread went when it was absorbed by another. */
  mergedInto?: string
  /** Wall-clock expiry: when the scene passes this, the thread is spent. */
  expires?: { day: number; time: string }
  /** Node ids this thread touches; feeds the scene graph. */
  links?: string[]
}

export type ActionKind = 'say' | 'do' | 'move' | 'use' | 'observe'

/**
 * Which room the player is speaking from. `scene` is the world; `mind` is the
 * conversation with the narrator inside the character's own head.
 */
export type Channel = 'scene' | 'mind'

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

/* ------------------------------------------------------------------ *
 * Cast: independent agents
 * ------------------------------------------------------------------ */

export interface Drives {
  /** What this person is actively trying to get. */
  want: Loc
  /** What they will not risk, and therefore what bends them. */
  fear: Loc
  /** Something true they are hiding. Never shown in the status sheet. */
  secret?: Loc
}

export interface Agenda {
  id: string
  title: Loc
  /** 0..100 — advances every turn on its own, whether or not the player looks. */
  progress: number
  /** The line the world reports when the clock completes. */
  onComplete: Loc
  /** Node id this agenda is aimed at (place, item, person, thread). */
  targetId?: string
}

export type Presence = 'present' | 'offstage' | 'gone'

export interface Character {
  id: string
  name: Loc
  /** Only when the player has actually learned it. */
  surname?: Loc
  /** False for someone the player has met but cannot name yet. */
  nameKnown?: boolean
  /** False once they are dead; the directory paints them black. */
  alive?: boolean
  role: Loc
  /** How they speak: register, tics, what they refuse to say. */
  speech: Loc
  drives: Drives
  agenda: Agenda
  presence: Presence
  /**
   * How far away they are, in play terms: `here` (same room), `near` (the same
   * street or the next one — you can reach them this turn), `far`, or `unknown`
   * when the player has lost track. This is what makes a person "interactable"
   * in the directory without pretending everyone is in the room with you.
   */
  proximity?: 'here' | 'near' | 'far' | 'unknown'
  /** 0..100 — how hard they are trying to be near the player right now. */
  pull: number
}

/* ------------------------------------------------------------------ *
 * Memory: the fact ledger
 * ------------------------------------------------------------------ */

export type FactKind = 'clue' | 'insight' | 'promise' | 'secret' | 'fact'
export type FactStatus = 'open' | 'known' | 'resolved'

export interface Fact {
  id: string
  text: Loc
  kind: FactKind
  status: FactStatus
  /** 0..100 — ranking into the prompt; pinned facts never fall out. */
  salience: number
  /** Graph node ids this fact connects. */
  links: string[]
  turn: number
  pinned?: boolean
  /** True for developments the character has not witnessed (offscreen beats). */
  offscreen?: boolean
}

/* ------------------------------------------------------------------ *
 * Scene graph
 * ------------------------------------------------------------------ */

export type NodeKind = 'character' | 'thread' | 'fact' | 'place' | 'item'

export type EdgeKind = 'involves' | 'hints' | 'opposes' | 'owes' | 'at' | 'holds'

export interface GraphEdge {
  from: string
  to: string
  kind: EdgeKind
  note?: Loc
}

export interface NarrativeEntry {
  id: string
  role: 'narrator' | 'player' | 'system'
  /** Defaults to 'scene' for older saves. */
  channel?: Channel
  text: Loc
  day: number
  time: string
  place: Loc
  /** Free-form tags used for filtering the thread later. */
  tags?: string[]
  /**
   * Who wrote it. There is only one writer now — kept as a field so a stored
   * session can never quietly carry prose of unknown origin.
   */
  source?: 'model'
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
  /** What this character can actually do. Starts at the origin, grows by play. */
  skills: Skill[]
}

/**
 * Who the player decided to be, asked once at the start of a session and stored
 * with the save. After that it is world state, not a form.
 */
export interface Origin {
  name: string
  temperament: Loc
  looks: Loc
  past: Loc
  context: Loc
  /** Where the player wants the first scene to begin, in their own words. */
  start?: Loc
  /** What they are after — the thing they would take a risk for. */
  want?: Loc
  /** What they are afraid of, or avoiding. */
  fear?: Loc
  /** Something they carry, named by them rather than seeded. */
  keepsake?: Loc
  recordedAt?: number
}

export interface GameState {
  version: 1
  lang: Lang
  scene: Scene
  player: Player
  inventory: Item[]
  relations: Relation[]
  characters: Character[]
  facts: Fact[]
  missions: Mission[]
  edges: GraphEdge[]
  cards: ActionCard[]
  /** The relationship ledger: acts the player committed, newest last. */
  decisions: Decision[]
  /** What the narrator looked up, newest last. Reference material only. */
  dossier?: ResearchNote[]
  /** The session's history, compacted: opening lines are never dropped. */
  chronicle?: ChronicleEntry[]
  /** Filled in once by the origin form; absent for sessions that skipped it. */
  origin?: Origin
  log: NarrativeEntry[]
  /** Completed narrator exchanges; drives pacing and fatigue. */
  turn: number
  /** Which seed this run began from — the narrator's opening brief hangs off it. */
  opening?: 'terminal' | 'cistern' | 'laundry' | 'relay' | 'yard'
  /** Reproducibility: the same seed builds the same city. */
  seed: number
  /** The living world: attention, consequences in flight, offscreen beats. */
  world: WorldState
}

/* ------------------------------------------------------------------ *
 * Decisions — what the player did to whom
 * ------------------------------------------------------------------ */

export type DecisionKind =
  | 'helped'
  | 'harmed'
  | 'lied'
  | 'threatened'
  | 'ignored'
  | 'kept-promise'
  | 'broke-promise'

/**
 * A remembered act, not a mood. Stance and trust are derived from these, so a
 * relationship in turn 20 is explainable by the things that actually happened.
 */
export interface Decision {
  id: string
  characterId: string
  kind: DecisionKind
  /** 1 (small) .. 3 (the kind of thing they do not forget). */
  weight: 1 | 2 | 3
  text: Loc
  turn: number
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
  /** Absorb this thread into another one instead of closing it. */
  mergedInto?: string
  /** Give the thread a wall-clock deadline. */
  expires?: { day: number; time: string }
}

/**
 * The only thing the narrator is allowed to change. Every field is optional so
 * a model reply may omit whole sections; unknown ids are ignored by the reducer
 * instead of throwing.
 */
export interface CharacterPatch {
  id: string
  presence?: Presence
  proximity?: 'here' | 'near' | 'far' | 'unknown'
  alive?: boolean
  name?: Loc
  surname?: Loc
  nameKnown?: boolean
  role?: Loc
  pull?: number
  agendaProgress?: number
  agendaNote?: Loc
}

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
  /** New or updated ledger entries. */
  facts?: Fact[]
  /** Retire a fact once the story has spent it. */
  resolveFacts?: string[]
  /** Autonomous-agent updates, e.g. a character leaving the room. */
  characters?: CharacterPatch[]
  /** People the world just made concrete — a stranger the player turned to. */
  addCharacters?: Character[]
  /** Competence earned this turn (practice, a teacher, a manual). */
  skills?: Skill[]
  /** New graph edges discovered by the narrator. */
  edges?: GraphEdge[]
  /** Acts that should move a relationship. Weighted, idempotent per turn. */
  decisions?: Decision[]
  /** Gear the player handled: the engine answers what they found — a model only narrates it. */
  inspections?: ItemRef[]
  cards?: ActionCard[]
  /** A real-world question for the research desk; the answer lands next turn. */
  lookup?: string
  /** One compact line for the chronicle, in the player's language. */
  chronicle?: string
}

/** One compact line of the session's own history, for long-game compaction. */
export interface ChronicleEntry {
  turn: number
  text: Loc
}

/** One line on the narrator's research desk. Reference, never plot. */
export interface ResearchNote {
  query: string
  answer: string
  sources: string[]
  at: number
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
  channel: Channel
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
  /** Only a model writes prose; there is nothing else it could be. */
  source: 'model'
  /** Which model answered, when the transport knows. */
  model?: string
}
