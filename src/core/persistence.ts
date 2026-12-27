/**
 * Save/load: a shelf of sessions, not a single slot.
 *
 * A chat client keeps your conversations in a list and lets you start another
 * without losing the first; a game that overwrites its only save every time you
 * press "new" is a different, worse thing. Each session has its own key, plus one
 * index so the sidebar can draw the list without parsing every save.
 *
 * Provider settings stay outside the shelf — they are about the machine, not the
 * story, and a key never goes into any of these keys.
 */

import { freshState } from './content.ts'
import { resolveLoc } from './loc.ts'
import { DEFAULT_MODEL, KILO_BASE_URL, RETIRED_DEFAULT_MODELS } from './freeModels.ts'
import type { GameState, Lang } from './types.ts'

/**
 * The shelf moved to `v2` on purpose. Earlier builds wrote sessions whose prose
 * came from a scripted stand-in narrator, and the first thing a returning player
 * saw was a story they never played. A new namespace is the only honest repair
 * for that: the old keys stay behind untouched and the app opens clean.
 */
const INDEX_KEY = 'ravi.sessions.v2'
const SETTINGS_KEY = 'ravi.settings.v2'

/** The save key for one session. */
const sessionKey = (id: string) => `ravi.session.v2:${id}`

export interface SessionMeta {
  id: string
  /** What the sidebar shows: the player's first words, else the place they woke in. */
  title: string
  turn: number
  day: number
  time: string
  place: string
  /** Epoch ms — the list is newest first. */
  updatedAt: number
}

export interface ProviderSettings {
  /** 'proxy' uses this app's own /api/narrate; 'direct' hits the provider. */
  mode: 'proxy' | 'direct'
  baseUrl: string
  model: string
  temperature: number
  /** Direct mode only. */
  apiKey?: string
  /**
   * Keep the key in localStorage on *this* device.
   *
   * Off by default: a pasted key that survives a reload is convenient and a
   * liability, and the free catalogue needs no key at all. The setting is
   * explicit and the key never leaves this browser either way.
   */
  rememberKey?: boolean
  /**
   * When the proxy is not there (a static host, the published build), try the
   * gateway straight from the browser instead of falling back to prose.
   */
  autoDirect?: boolean
}

export const defaultSettings: ProviderSettings = {
  mode: 'proxy',
  baseUrl: KILO_BASE_URL,
  model: DEFAULT_MODEL,
  temperature: 0.85,
  autoDirect: true,
  rememberKey: false,
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

export function loadSettings(): ProviderSettings {
  const store = storage()
  if (!store) return defaultSettings
  try {
    const raw = store.getItem(SETTINGS_KEY)
    if (!raw) return defaultSettings
    const saved = JSON.parse(raw) as Partial<ProviderSettings>
    // A model the player never chose is not a choice: an inherited default follows
    // the current build's default (see RETIRED_DEFAULT_MODELS).
    if (saved.model && RETIRED_DEFAULT_MODELS.includes(saved.model)) saved.model = DEFAULT_MODEL
    return { ...defaultSettings, ...saved }
  } catch {
    return defaultSettings
  }
}

export function saveSettings(settings: ProviderSettings): void {
  // The key is only written when the player asked for it to be.
  const { apiKey, ...rest } = settings
  const payload = settings.rememberKey && apiKey ? { ...rest, apiKey } : rest
  storage()?.setItem(SETTINGS_KEY, JSON.stringify(payload))
}

/**
 * Saves are versioned by shape, not by migration scripts. Anything a previous
 * build did not write is filled in here — a save that predates the decision
 * ledger or the origin form must still open instead of crashing the app.
 */
function normalise(parsed: GameState, lang: Lang): GameState {
  const array = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])
  return {
    ...parsed,
    lang,
    inventory: array(parsed.inventory),
    relations: array(parsed.relations),
    characters: array(parsed.characters),
    facts: array(parsed.facts),
    missions: array(parsed.missions),
    edges: array(parsed.edges),
    cards: array(parsed.cards),
    decisions: array(parsed.decisions),
    dossier: array(parsed.dossier),
    chronicle: array(parsed.chronicle),
    log: array(parsed.log),
    // Older saves predate the living world; give them an empty one rather than
    // making the app crash on a save it wrote itself two builds ago.
    player: {
      ...parsed.player,
      skills: array(parsed.player?.skills),
    },
    world: {
      attention: typeof parsed.world?.attention === 'number' ? parsed.world.attention : 0,
      ripples: array(parsed.world?.ripples),
      beats: array(parsed.world?.beats),
      places: array(parsed.world?.places),
    },
  }
}

export function newSessionId(now = Date.now()): string {
  return `s${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function loadIndex(): SessionMeta[] {
  const store = storage()
  if (!store) return []
  try {
    const raw = store.getItem(INDEX_KEY)
    const parsed = raw ? (JSON.parse(raw) as SessionMeta[]) : []
    return Array.isArray(parsed)
      ? parsed
          .filter((entry) => entry && typeof entry.id === 'string')
          .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
      : []
  } catch {
    return []
  }
}

function writeIndex(list: SessionMeta[]): void {
  try {
    storage()?.setItem(INDEX_KEY, JSON.stringify(list))
  } catch {
    // A full quota should never interrupt play.
  }
}

/** A title that is about this session, not about the game. */
export function titleOf(state: GameState, lang: Lang): string {
  const spoken = state.log.find((entry) => entry.role === 'player')
  if (spoken) return resolveLoc(spoken.text, lang).replace(/\s+/g, ' ').slice(0, 48)
  const place = resolveLoc(state.scene.place, lang)
  const name = resolveLoc(state.player.name, lang)
  return lang === 'fa' ? `${name} — ${place}` : `${name} — ${place}`
}

export function writeSession(id: string, state: GameState): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(sessionKey(id), JSON.stringify(state))
  } catch {
    return
  }
  const meta: SessionMeta = {
    id,
    title: titleOf(state, state.lang),
    turn: state.turn,
    day: state.scene.day,
    time: state.scene.time,
    place: resolveLoc(state.scene.place, state.lang),
    updatedAt: Date.now(),
  }
  const list = loadIndex().filter((entry) => entry.id !== id)
  writeIndex([meta, ...list].slice(0, 40))
}

/**
 * Everything the shelf holds, in one file.
 *
 * Saves live in this browser's localStorage and nowhere else — no account, no
 * server, no copy in the repository. That is the right default for a story the
 * player owns, and it is also why an honest app has to offer a way out: a browser
 * profile, a cleared cache or a new laptop would otherwise be the end of a run.
 */
export interface SessionBackup {
  app: 'ravi'
  version: 2
  exportedAt: number
  sessions: Array<{ meta: SessionMeta; state: GameState }>
}

export function exportSessions(lang: Lang): SessionBackup {
  const store = storage()
  const sessions: SessionBackup['sessions'] = []
  for (const meta of loadIndex()) {
    const raw = store?.getItem(sessionKey(meta.id))
    if (!raw) continue
    try {
      sessions.push({ meta, state: normalise(JSON.parse(raw) as GameState, lang) })
    } catch {
      // A corrupt key is skipped rather than poisoning the whole file.
    }
  }
  return { app: 'ravi', version: 2, exportedAt: Date.now(), sessions }
}

/**
 * Read a file back. Existing runs win when they are newer, so importing an old
 * backup can never rewind a session that has moved on; anything unreadable is
 * counted and skipped instead of throwing halfway through the file.
 */
export function importSessions(text: string, lang: Lang): { imported: number; skipped: number } {
  const store = storage()
  if (!store) return { imported: 0, skipped: 0 }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { imported: 0, skipped: 0 }
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { sessions?: unknown } | null)?.sessions
  if (!Array.isArray(list)) return { imported: 0, skipped: 0 }

  const existing = new Map(loadIndex().map((meta) => [meta.id, meta]))
  let imported = 0
  let skipped = 0
  for (const entry of list) {
    const item = entry as { meta?: Partial<SessionMeta>; state?: GameState }
    const id = typeof item?.meta?.id === 'string' ? item.meta.id : undefined
    const state = item?.state
    if (!id || !state || !Array.isArray(state.log)) {
      skipped += 1
      continue
    }
    const restored = normalise(state, state.lang ?? lang)
    const known = existing.get(id)
    const updatedAt = item.meta?.updatedAt ?? Date.now()
    if (known && (known.updatedAt ?? 0) >= updatedAt) {
      skipped += 1
      continue
    }
    const meta: SessionMeta = {
      id,
      title: item.meta?.title ?? titleOf(restored, restored.lang),
      turn: typeof restored.turn === 'number' ? restored.turn : 0,
      day: restored.scene?.day ?? 1,
      time: restored.scene?.time ?? '',
      place: resolveLoc(restored.scene?.place ?? { fa: '', en: '' }, restored.lang),
      updatedAt,
    }
    try {
      store.setItem(sessionKey(id), JSON.stringify(restored))
    } catch {
      skipped += 1
      continue
    }
    existing.set(id, meta)
    imported += 1
  }
  writeIndex([...existing.values()].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, 40))
  return { imported, skipped }
}

export function readSession(id: string, lang: Lang): GameState | undefined {
  const store = storage()
  if (!store) return undefined
  try {
    const raw = store.getItem(sessionKey(id))
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as GameState
    if (parsed?.version !== 1 || !Array.isArray(parsed.log)) return undefined
    return normalise(parsed, lang)
  } catch {
    return undefined
  }
}

export function deleteSession(id: string): void {
  storage()?.removeItem(sessionKey(id))
  writeIndex(loadIndex().filter((entry) => entry.id !== id))
}

export function freshGame(lang: Lang, seed?: number): GameState {
  return freshState(lang, seed)
}

export function exportSave(state: GameState): string {
  return JSON.stringify(state, null, 2)
}

export function importSave(text: string, lang: Lang): GameState | undefined {
  try {
    const parsed = JSON.parse(text) as GameState
    if (parsed?.version !== 1 || !Array.isArray(parsed.log)) return undefined
    return normalise(parsed, lang)
  } catch {
    return undefined
  }
}
