/**
 * The scene graph.
 *
 * Nodes are the things the story can be about — people, open threads, live
 * facts, and any place or item a fact points at. Edges are declared by the seed
 * world and by the narrator, and a fact with no edge is flagged for the narrator
 * to fix, because an unconnected clue is a clue that gets forgotten.
 *
 * The same structure feeds three consumers: the prompt (a compact adjacency
 * list), the Mind sheet (a radial picture), and the reducer's integrity checks.
 */

import { resolveLoc } from './loc.ts'
import type { Character, GameState, GraphEdge, Lang, Loc, Mission } from './types.ts'

export type SceneNodeKind = 'character' | 'thread' | 'fact' | 'place' | 'item'

export interface SceneNode {
  id: string
  kind: SceneNodeKind
  label: Loc
}

const OPEN_THREAD = new Set(['open', 'active'])
const LIVE_FACT = new Set(['open', 'known'])

/** Every node worth drawing: cast, open threads, live facts, plus stubs they point at. */
export function sceneNodes(state: GameState): SceneNode[] {
  const nodes: SceneNode[] = []
  const add = (node: SceneNode) => {
    if (!nodes.some((entry) => entry.id === node.id)) nodes.push(node)
  }

  state.characters
    .filter((character) => character.presence !== 'gone')
    .forEach((character) => add({ id: character.id, kind: 'character', label: character.name }))
  state.missions
    .filter((mission) => OPEN_THREAD.has(mission.status))
    .forEach((mission) => add({ id: mission.id, kind: 'thread', label: mission.title }))
  state.facts
    .filter((fact) => LIVE_FACT.has(fact.status))
    .forEach((fact) => add({ id: fact.id, kind: 'fact', label: fact.text }))

  // Stubs for referenced ids we have no entity for: a place, an item, a lost thread.
  for (const edge of sceneEdges(state)) {
    for (const id of [edge.from, edge.to]) {
      if (nodes.some((node) => node.id === id)) continue
      const mission = state.missions.find((entry) => entry.id === id)
      const item = state.inventory.find((entry) => entry.id === id)
      add({
        id,
        kind: mission ? 'thread' : item ? 'item' : 'place',
        label: mission?.title ?? item?.name ?? { fa: id, en: id },
      })
    }
  }
  return nodes
}

export function sceneEdges(state: GameState): GraphEdge[] {
  const ids = new Set<string>([
    ...state.characters.map((character) => character.id),
    ...state.missions.map((mission) => mission.id),
    ...state.facts.map((fact) => fact.id),
  ])

  const declared = state.edges.filter((edge) => edge.from !== edge.to)

  // Facts contribute their own edges to whatever they point at.
  const fromFacts: GraphEdge[] = []
  for (const fact of state.facts) {
    if (!LIVE_FACT.has(fact.status)) continue
    for (const link of fact.links) {
      if (link === fact.id) continue
      fromFacts.push({ from: fact.id, to: link, kind: 'hints' })
    }
  }

  // A thread touches the characters it names.
  const fromThreads: GraphEdge[] = []
  for (const mission of state.missions) {
    for (const link of mission.links ?? []) {
      if (!ids.has(link) && !state.inventory.some((item) => item.id === link)) continue
      fromThreads.push({ from: mission.id, to: link, kind: 'involves' })
    }
  }

  const all = [...declared, ...fromFacts, ...fromThreads]
  const seen = new Set<string>()
  return all.filter((edge) => {
    const key = [edge.from, edge.to, edge.kind].sort().join('|')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function neighbours(state: GameState, id: string): string[] {
  const out = new Set<string>()
  for (const edge of sceneEdges(state)) {
    if (edge.from === id) out.add(edge.to)
    if (edge.to === id) out.add(edge.from)
  }
  return [...out]
}

/** Facts that point at nothing: the narrator is asked to wire them next turn. */
export function danglingFacts(state: GameState): string[] {
  return state.facts
    .filter((fact) => fact.status !== 'resolved' && fact.links.length === 0)
    .map((fact) => fact.id)
}

/**
 * The connection list, capped.
 *
 * A long session records hundreds of edges; sending them all is how a prompt
 * stops being a prompt. The most connected nodes are kept, and the rest is
 * counted, so the narrator knows there is more without paying for it.
 */
export const GRAPH_EDGE_LIMIT = 36

export function graphDigest(state: GameState, lang: Lang): string {
  const edges = sceneEdges(state)
  if (!edges.length) return 'GRAPH\n(no connections recorded yet)'
  const shown = edges.slice(0, GRAPH_EDGE_LIMIT)
  const hidden = edges.length - shown.length
  const lines = shown.map((edge) => `${edge.from} —${edge.kind}→ ${edge.to}`)
  if (hidden > 0) lines.push(`… and ${hidden} more connections already recorded`)
  const dangling = danglingFacts(state)
  return [
    'GRAPH (node —relation→ node; reuse these ids, and connect every new clue)',
    ...lines,
    dangling.length
      ? `unconnected facts (link them next turn): ${dangling
          .map((id) => {
            const fact = state.facts.find((entry) => entry.id === id)
            return fact ? `${id} (${resolveLoc(fact.text, lang)})` : id
          })
          .join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export interface LaidOutNode extends SceneNode {
  x: number
  y: number
  /** 0 = inner ring (characters), 1 = threads, 2 = facts and stubs. */
  ring: number
  /** Short, already-translated label for the SVG. */
  text: string
}

const RING_ORDER: Record<SceneNodeKind, number> = {
  character: 0,
  thread: 1,
  fact: 2,
  place: 2,
  item: 2,
}

/**
 * Deterministic radial layout for the Mind sheet's SVG: characters in the middle
 * ring, then threads, then facts and stubs. No physics loop, so a re-render never
 * makes the picture jump.
 */
export function radialLayout(
  nodes: SceneNode[],
  size: number,
  lang: Lang,
): LaidOutNode[] {
  const rings = [0, 1, 2].map((ring) => nodes.filter((node) => RING_ORDER[node.kind] === ring))
  const centre = size / 2
  const radii = [size * 0.16, size * 0.32, size * 0.45]

  return rings.flatMap((group, ringIndex) =>
    group.map((node, index) => {
      const angle = (index / Math.max(1, group.length)) * Math.PI * 2 - Math.PI / 2
      const radius = radii[ringIndex] ?? radii[2]!
      return {
        ...node,
        ring: ringIndex,
        x: centre + Math.cos(angle) * radius,
        y: centre + Math.sin(angle) * radius,
        text: resolveLoc(node.label, lang).slice(0, 42),
      }
    }),
  )
}

export function characterById(state: GameState, id: string): Character | undefined {
  return state.characters.find((character) => character.id === id)
}

export function threadById(state: GameState, id: string): Mission | undefined {
  return state.missions.find((mission) => mission.id === id)
}
