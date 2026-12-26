/**
 * Save/load. One slot, keyed by scenario, plus a separate block for provider
 * settings — which never contains the key, only the endpoint and model.
 */

import { seedState } from './content.ts'
import { DEFAULT_MODEL, KILO_BASE_URL } from './freeModels.ts'
import type { GameState, Lang } from './types.ts'

const SAVE_KEY = 'ravi.save.v1'
const SETTINGS_KEY = 'ravi.settings.v2'

export interface ProviderSettings {
  /** 'proxy' uses this app's own /api/narrate; 'direct' hits the provider. */
  mode: 'proxy' | 'direct'
  baseUrl: string
  model: string
  temperature: number
  /** Direct mode only. Never persisted: it lives in memory for this tab. */
  apiKey?: string
}

export const defaultSettings: ProviderSettings = {
  mode: 'proxy',
  baseUrl: KILO_BASE_URL,
  model: DEFAULT_MODEL,
  temperature: 0.85,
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
  const { apiKey: _apiKey, ...rest } = settings
  storage()?.setItem(SETTINGS_KEY, JSON.stringify(rest))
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

export function loadSave(lang: Lang): GameState | undefined {
  const store = storage()
  if (!store) return undefined
  try {
    const raw = store.getItem(SAVE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as GameState
    if (parsed?.version !== 1 || !Array.isArray(parsed.log)) return undefined
    return normalise(parsed, lang)
  } catch {
    return undefined
  }
}

export function writeSave(state: GameState): void {
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(state))
  } catch {
    // A full quota should never interrupt play.
  }
}

export function clearSave(): void {
  storage()?.removeItem(SAVE_KEY)
}

export function freshGame(lang: Lang): GameState {
  return seedState(lang)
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
