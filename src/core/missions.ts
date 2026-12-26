/**
 * Thread lifecycle.
 *
 * A mission or event may be absorbed by another thread, or simply run out of
 * time. Neither case deletes anything: `merged` keeps a pointer to the thread
 * that swallowed it, and `expired` keeps the corpse on the rail, dimmed. The
 * player should always be able to see what the story did to their threads.
 */

import type { GameState, Mission, MissionStatus } from './types.ts'

export function minutesOfTime(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match) return 0
  return Number(match[1]) * 60 + Number(match[2])
}

/** Absolute minutes since day 1, 00:00. */
export function absoluteMinutes(day: number, time: string): number {
  return (Math.max(1, day) - 1) * 24 * 60 + minutesOfTime(time)
}

export function sceneMinutes(state: GameState): number {
  return absoluteMinutes(state.scene.day, state.scene.time)
}

const SPENT: MissionStatus[] = ['done', 'failed', 'merged', 'expired']

export function isSpent(mission: Mission): boolean {
  return SPENT.includes(mission.status)
}

/** Close everything whose clock the scene has passed. */
export function expireThreads(state: GameState): GameState {
  const now = sceneMinutes(state)
  let changed = false
  const missions = state.missions.map((mission) => {
    if (isSpent(mission) || !mission.expires) return mission
    if (absoluteMinutes(mission.expires.day, mission.expires.time) > now) return mission
    changed = true
    return { ...mission, status: 'expired' as const }
  })
  return changed ? { ...state, missions } : state
}

/** Absorb one thread into another; the absorbed one stays, pointed at its host. */
export function mergeThread(
  state: GameState,
  from: string,
  into: string,
): GameState {
  const host = state.missions.find((mission) => mission.id === into)
  const source = state.missions.find((mission) => mission.id === from)
  if (!host || !source || from === into) return state
  if (isSpent(source)) return state

  const missions = state.missions.map((mission) => {
    if (mission.id === from) {
      return {
        ...mission,
        status: 'merged' as const,
        mergedInto: into,
        expires: undefined,
        urgency: 0 as const,
      }
    }
    if (mission.id === into) {
      // The host inherits the absorbed thread's urgency and graph links.
      return {
        ...mission,
        urgency: Math.max(mission.urgency, source.urgency) as 0 | 1 | 2 | 3,
        links: [...new Set([...(mission.links ?? []), ...(source.links ?? []), from])],
      }
    }
    return mission
  })

  const edges = [
    ...state.edges.filter((edge) => !(edge.from === from && edge.to === into)),
    { from, to: into, kind: 'involves' as const },
  ]

  return { ...state, missions, edges }
}

/** Threads that are still pulling at the player, most urgent first. */
export function liveThreads(state: GameState): Mission[] {
  return state.missions
    .filter((mission) => !isSpent(mission))
    .sort((a, b) => b.urgency - a.urgency)
}

export function mergedChain(state: GameState, id: string): Mission[] {
  const chain: Mission[] = []
  let current = state.missions.find((mission) => mission.id === id)
  const guard = new Set<string>()
  while (current && !guard.has(current.id)) {
    guard.add(current.id)
    chain.push(current)
    const nextId: string | undefined = current.mergedInto
    current = nextId ? state.missions.find((mission) => mission.id === nextId) : undefined
  }
  return chain
}

/**
 * Move the wall clock forward. Lives here, with the rest of the clock maths, so
 * the reducer can charge time without importing the offline narrator.
 */
/**
 * Move the clock, and the calendar with it.
 *
 * The old helper wrapped 23:42 to 00:04 and left the day on 1, which quietly
 * broke every deadline in the game: a ration that expires at noon of day one can
 * never expire if the day never turns. A night has to become the next day.
 */
export function tickClock(day: number, time: string, minutes: number): { day: number; time: string } {
  const total = minutesOfTime(time) + Math.max(0, Math.round(minutes))
  const days = Math.floor(total / (24 * 60))
  const rest = ((total % (24 * 60)) + 24 * 60) % (24 * 60)
  const hours = Math.floor(rest / 60)
  return {
    day: Math.max(1, day + days),
    time: `${String(hours).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`,
  }
}

export function advanceClock(time: string, minutes: number): string {
  const total = (minutesOfTime(time) + Math.max(0, Math.round(minutes))) % (24 * 60)
  const hours = Math.floor(total / 60)
  return `${String(hours).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
