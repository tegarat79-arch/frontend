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
import { DEFAULT_MODEL, KILO_BASE_URL } from './freeModels.ts'
import type { GameState, Lang } from './types.ts'

const LEGACY_SAVE_KEY = 'ravi.save.v1'
const INDEX_KEY = 'ravi.sessions.v1'
const SETTINGS_KEY = 'ravi.settings.v2'

/** The save key for one session. */
const sessionKey = (id: string) => `ravi.session.v1:${id}`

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
    return { ...defaultSettings, ...(JSON.parse(raw) as Partial<ProviderSettings>) }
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

/** The newest session, for the boot path. */
export function lastSessionId(): string | undefined {
  return loadIndex()[0]?.id
}

/**
 * One-time rescue of the single-slot save this app used before it had a shelf:
 * an old player opens the app and their run is the first session, not a stranger.
 */
export function adoptLegacySave(lang: Lang): { id: string; state: GameState } | undefined {
  const store = storage()
  if (!store) return undefined
  try {
    const raw = store.getItem(LEGACY_SAVE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as GameState
    if (parsed?.version !== 1 || !Array.isArray(parsed.log)) return undefined
    const id = newSessionId()
    const state = normalise(parsed, lang)
    writeSession(id, state)
    store.removeItem(LEGACY_SAVE_KEY)
    return { id, state }
  } catch {
    return undefined
  }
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
