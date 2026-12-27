/**
 * The three systems that make the world feel alive rather than generated:
 * the fact ledger, the autonomous cast clocks, and the scene graph — plus the
 * mind channel, which is only allowed to touch the first of them.
 */

import { describe, expect, it } from 'vitest'
import { castDigest, tickAgendas, visibleCast } from '../agents.ts'
import { seedState } from '../../test/fixture.ts'
import { applyDelta } from '../engine.ts'
import {
  danglingFacts,
  graphDigest,
  neighbours,
  radialLayout,
  sceneEdges,
  sceneNodes,
} from '../graph.ts'
import { factDigest, makeFact, rankedFacts, rememberFacts } from '../memory.ts'
import { mergeThread, mergedChain } from '../missions.ts'
import { buildSystemPrompt } from '../prompt.ts'
import { sanitiseMindDelta } from '../turn.ts'
import { play } from '../../test/play.ts'

const state = () => seedState('fa', 4242)

describe('fact ledger', () => {
  it('deduplicates by meaning, not by id', () => {
    const base = state()
    const first = rememberFacts(base, [
      makeFact({ id: 'a', text: { fa: 'کریم دروغ می‌گوید', en: 'Karim is lying' }, kind: 'clue' }),
    ])
    const second = rememberFacts(first, [
      makeFact({ id: 'b', text: { fa: 'کریم دروغ می‌گوید.', en: 'karim is lying.' }, kind: 'clue' }),
    ])
    expect(second.facts).toHaveLength(first.facts.length)
  })

  it('merges links when the same clue comes back wired differently', () => {
    const base = state()
    const first = rememberFacts(base, [
      makeFact({
        id: 'a',
        text: { fa: 'دود از شمال', en: 'Smoke from the north' },
        kind: 'clue',
        links: ['mira'],
      }),
    ])
    const second = rememberFacts(first, [
      makeFact({
        id: 'b',
        text: { fa: 'دود از شمال', en: 'Smoke from the north' },
        kind: 'clue',
        links: ['the-bus'],
      }),
    ])
    const entry = second.facts.find((fact) => fact.text.en === 'Smoke from the north')
    expect(entry?.links).toEqual(expect.arrayContaining(['mira', 'the-bus']))
  })

  it('ranks pinned entries first and keeps the slice bounded', () => {
    const ranked = rankedFacts(state(), 3)
    expect(ranked).toHaveLength(3)
    expect(ranked[0]?.pinned).toBe(true)
  })

  it('writes a digest the prompt can carry', () => {
    const digest = factDigest(state(), 'fa')
    expect(digest).toContain('LEDGER')
    expect(digest).toContain('pinned')
    expect(digest).toContain('راستش')
  })

  it('marks resolved facts without deleting the history', () => {
    const base = state()
    const resolved = applyDelta(base, { resolveFacts: ['bus-three-times'] })
    const entry = resolved.facts.find((fact) => fact.id === 'bus-three-times')
    expect(entry?.status).toBe('resolved')
    expect(resolved.facts).toHaveLength(base.facts.length)
  })
})

describe('autonomous cast', () => {
  it('advances private clocks every scene turn, faster offstage', () => {
    const base = state()
    const tick = tickAgendas(base)
    const mira = (id: string) =>
      tick.state.characters.find((character) => character.id === id)?.agenda.progress ?? 0
    expect(mira('mira')).toBeGreaterThan(
      base.characters.find((character) => character.id === 'mira')!.agenda.progress,
    )
    // Mira is present (slower), Karim is offstage (faster).
    const miraDelta =
      mira('mira') - base.characters.find((character) => character.id === 'mira')!.agenda.progress
    const karimDelta =
      mira('sgt-karim') -
      base.characters.find((character) => character.id === 'sgt-karim')!.agenda.progress
    expect(karimDelta).toBeGreaterThan(miraDelta)
  })

  it('acts on its own when a clock completes, and reports it with high salience', () => {
    const base = state()
    const primed = {
      ...base,
      characters: base.characters.map((character) =>
        character.id === 'sgt-karim'
          ? { ...character, agenda: { ...character.agenda, progress: 99 } }
          : character,
      ),
    }
    const tick = tickAgendas(primed)
    expect(tick.developments).toHaveLength(1)
    const produced = tick.state.facts.at(-1)
    // A clock completes again and again, so its report is loud but not pinned:
    // pinning is reserved for the few things the whole story stands on.
    expect(produced?.salience).toBeGreaterThanOrEqual(85)
    expect(produced?.pinned).not.toBe(true)
    expect(produced?.links).toContain('sgt-karim')
    expect(
      tick.state.characters.find((character) => character.id === 'sgt-karim')?.agenda.progress,
    ).toBe(0)
  })

  it('is deterministic for the same input', () => {
    expect(tickAgendas(state()).state.characters).toEqual(tickAgendas(state()).state.characters)
  })

  it('orders the cast by presence and pull, and states their drives in the prompt', () => {
    const base = state()
    expect(visibleCast(base)[0]?.presence).toBe('present')
    const digest = castDigest(base, 'en')
    expect(digest).toContain('independent agents')
    expect(digest).toContain('wants:')
    expect(digest).toContain('own agenda:')
    expect(digest).not.toContain('server')
  })
})

describe('scene graph', () => {
  it('builds nodes for cast, open threads and live facts', () => {
    const nodes = sceneNodes(state())
    const kinds = new Set(nodes.map((node) => node.kind))
    expect(kinds.has('character')).toBe(true)
    expect(kinds.has('thread')).toBe(true)
    expect(kinds.has('fact')).toBe(true)
  })

  it('derives edges from facts and thread links without duplicates', () => {
    const edges = sceneEdges(state())
    const keys = edges.map((edge) => `${edge.from}|${edge.to}|${edge.kind}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(edges.some((edge) => edge.from === 'karim-quota' && edge.to === 'water-first')).toBe(true)
  })

  it('knows its neighbours in both directions', () => {
    expect(neighbours(state(), 'water-first')).toEqual(
      expect.arrayContaining(['sgt-karim', 'mira']),
    )
  })

  it('reports facts that point at nothing', () => {
    const base = state()
    const orphaned = applyDelta(base, {
      facts: [
        makeFact({ id: 'orphan', text: { fa: 'بی‌یال', en: 'No edges' }, kind: 'clue', links: [] }),
      ],
    })
    expect(danglingFacts(orphaned)).toContain('orphan')
    expect(graphDigest(orphaned, 'en')).toContain('unconnected facts')
  })

  it('lays nodes out deterministically on rings', () => {
    const first = radialLayout(sceneNodes(state()), 320, 'fa')
    const second = radialLayout(sceneNodes(state()), 320, 'fa')
    expect(first.map((node) => [node.x, node.y])).toEqual(second.map((node) => [node.x, node.y]))
    expect(first.every((node) => node.x >= 0 && node.x <= 320)).toBe(true)
    expect(first.some((node) => node.ring === 0)).toBe(true)
  })
})

describe('thread lifecycle', () => {
  it('absorbs a thread and keeps it visible with a pointer to its host', () => {
    const merged = mergeThread(state(), 'the-bus', 'water-first')
    const bus = merged.missions.find((mission) => mission.id === 'the-bus')
    const host = merged.missions.find((mission) => mission.id === 'water-first')
    expect(bus?.status).toBe('merged')
    expect(bus?.mergedInto).toBe('water-first')
    expect(host?.links).toContain('the-bus')
    expect(mergedChain(merged, 'the-bus').map((mission) => mission.id)).toEqual([
      'the-bus',
      'water-first',
    ])
  })

  it('refuses to merge a closed thread or into itself', () => {
    const base = state()
    expect(mergeThread(base, 'water-first', 'water-first').missions).toEqual(base.missions)
    const done = { ...base, missions: base.missions.map((m) => ({ ...m, status: 'done' as const })) }
    expect(mergeThread(done, 'the-bus', 'water-first').missions).toEqual(done.missions)
  })

  it('expires threads whose deadline the scene walked past', () => {
    const base = state()
    const later = applyDelta(base, { scene: { time: '13:00' } })
    expect(later.missions.find((mission) => mission.id === 'water-first')?.status).toBe('expired')
  })

  it('applies merge through the delta path', () => {
    const merged = applyDelta(state(), { missions: [{ id: 'the-bus', mergedInto: 'water-first' }] })
    expect(merged.missions.find((mission) => mission.id === 'the-bus')?.status).toBe('merged')
  })
})

describe('mind channel', () => {
  it('drops every world-changing field from a model reply', () => {
    const delta = sanitiseMindDelta({
      scene: { time: '23:59' },
      addItems: [{ id: 'gun', name: { fa: 'سلاح', en: 'Gun' }, qty: 1, category: 'weapon' }],
      addMissions: [
        {
          id: 'x',
          kind: 'mission',
          title: { fa: 'x', en: 'x' },
          summary: { fa: 'x', en: 'x' },
          status: 'open',
          urgency: 1,
        },
      ],
      cards: [],
      characters: [{ id: 'mira', presence: 'gone' }],
      facts: [makeFact({ text: { fa: 'دریافت', en: 'Insight' }, kind: 'insight' })],
    })
    expect(delta?.facts).toHaveLength(1)
    expect(delta?.scene).toBeUndefined()
    expect(delta?.addItems).toBeUndefined()
    expect(delta?.addMissions).toBeUndefined()
    expect(delta?.characters).toBeUndefined()
  })

  it('pauses the world but still costs the body', async () => {
    const base = state()
    const { state: next } = await play(base, 'چه کسی دروغ می‌گوید؟', undefined, {
      channel: 'mind',
      now: () => 100,
    })
    expect(next.scene.time).toBe(base.scene.time)
    expect(next.player.vitals.mind).toBeLessThan(base.player.vitals.mind)
    expect(next.player.vitals.hunger).toBe(base.player.vitals.hunger)
    expect(next.characters.map((character) => character.agenda.progress)).toEqual(
      base.characters.map((character) => character.agenda.progress),
    )
    expect(next.log.at(-1)?.channel).toBe('mind')
  })

  it('produces an insight and wires it into the graph', async () => {
    const base = state()
    const { state: next } = await play(base, 'فکر می‌کنم', undefined, {
      channel: 'mind',
      now: () => 200,
    })
    const insight = next.facts.at(-1)
    expect(insight?.kind).toBe('insight')
    expect(insight?.links.length).toBeGreaterThan(0)
  })

  it('keeps scene turns on the other channel and moves the clock', async () => {
    const base = state()
    const { state: next } = await play(base, 'گوش می‌دهم', undefined, { now: () => 300 })
    expect(next.log.at(-1)?.channel).toBe('scene')
    expect(next.characters[0]?.agenda.progress).toBeGreaterThan(
      base.characters[0]?.agenda.progress ?? 0,
    )
  })
})

describe('prompt assembly with the new systems', () => {
  it('carries cast, ledger and graph sections', () => {
    const system = buildSystemPrompt(state(), 'scene')
    expect(system).toContain('CAST (independent agents')
    expect(system).toContain('LEDGER')
    expect(system).toContain('GRAPH')
    expect(system).toContain('CHANNEL: scene')
  })

  it('swaps in the mind rules and pauses the scene framing', () => {
    const system = buildSystemPrompt(state(), 'mind')
    expect(system).toContain('CHANNEL: mind')
    expect(system).toContain('scene **pauses**')
    expect(system).toContain('Nothing else')
  })

  it('tells the narrator that the world runs events, not objectives', () => {
    const system = buildSystemPrompt(state(), 'scene')
    expect(system).toContain('There are no objectives')
    expect(system).toContain('addMissions')
    expect(system).toContain('resolveFacts')
    expect(system).toContain('agendaProgress')
  })
})
