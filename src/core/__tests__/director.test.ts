/**
 * The director: rhythm instead of random events, compiled cards instead of a
 * fixed deck, and a relationship ledger built from what the player actually did.
 *
 * Every test here is a statement about a *state*, never about a roll: the same
 * world must always ask for the same kind of turn.
 */

import { describe, expect, it } from 'vitest'
import { composeCards } from '../cards.ts'
import { seedState } from '../../test/fixture.ts'
import {
  decisionDigest,
  decisionsAbout,
  makeDecision,
  recordDecisions,
  relationshipLine,
} from '../decisions.ts'
import { applyDelta } from '../engine.ts'
import { buildSystemPrompt } from '../prompt.ts'
import { analyseRhythm, rhythmDirective } from '../rhythm.ts'
import { scriptedReply } from '../../test/mockNarrator.ts'
import type { GameState, Mission } from '../types.ts'
import { play } from '../../test/play.ts'

const state = (mutate?: (draft: GameState) => void): GameState => {
  const base = seedState('fa', 2024)
  if (mutate) {
    const draft = structuredClone(base)
    mutate(draft)
    return draft
  }
  return base
}

const thread = (id: string, urgency: 0 | 1 | 2 | 3 = 1): Mission => ({
  id,
  kind: 'mission',
  title: { fa: `نخ ${id}`, en: `Thread ${id}` },
  summary: { fa: 'خلاصه', en: 'Summary' },
  status: 'open',
  urgency,
  steps: [],
  links: [],
})

describe('story rhythm', () => {
  it('asks for a revelation when there is nothing to chase', () => {
    const rhythm = analyseRhythm(state((draft) => { draft.missions = [] }))
    expect(rhythm.beat).toBe('revelation')
    expect(rhythm.openThreads).toBe(0)
  })

  it('asks for closure when too many wants are in the air', () => {
    const rhythm = analyseRhythm(
      state((draft) => {
        draft.missions = [thread('a'), thread('b'), thread('c'), thread('d')]
      }),
    )
    expect(rhythm.beat).toBe('closure')
  })

  it('escalates when a deadline is inside ninety minutes', () => {
    const rhythm = analyseRhythm(
      state((draft) => {
        draft.missions = [{ ...thread('water'), expires: { day: 1, time: '05:00' } }]
      }),
    )
    expect(rhythm.beat).toBe('escalation')
    expect(rhythm.deadlineIn).toBe(80)
  })

  it('breaks a long quiet stretch with a complication', () => {
    const quiet = state((draft) => {
      draft.turn = 9
      draft.facts = draft.facts.filter((fact) => fact.kind !== 'fact')
      draft.missions = [thread('a')]
    })
    expect(analyseRhythm(quiet).quiet).toBe(9)
    expect(analyseRhythm(quiet).beat).toBe('complication')
  })

  it('turns instead of peaking twice in a row', () => {
    const peak = state((draft) => {
      draft.scene.threat = 3
      draft.player.vitals = { health: 12, mind: 18, stamina: 10, hunger: 80, thirst: 90 }
      draft.missions = [thread('a')]
      draft.turn = 8
    })
    const first = analyseRhythm(peak)
    expect(first.tension).toBeGreaterThanOrEqual(72)
    expect(first.act).toBe('crisis')
    expect(first.beat).toBe('escalation')

    const again = analyseRhythm({
      ...peak,
      turn: 9,
      facts: [...peak.facts, { ...peak.facts[0]!, id: 'x', kind: 'fact', turn: 8 }],
    })
    expect(again.quiet).toBe(1)
    expect(again.beat).toBe('turn')
  })

  it('lets a calm, quiet scene breathe', () => {
    const calm = state((draft) => {
      draft.scene.threat = 0
      draft.player.vitals = { health: 100, mind: 100, stamina: 100, hunger: 10, thirst: 10 }
      draft.missions = [thread('a')]
      draft.turn = 6
      draft.facts = draft.facts.filter((fact) => fact.kind !== 'fact')
    })
    expect(analyseRhythm(calm).beat).toBe('breather')
  })

  it('is deterministic and never consults a seed', () => {
    const a = analyseRhythm(state())
    const b = analyseRhythm(state())
    expect(a).toEqual(b)
    expect(a.beat).not.toBe('turn')
    expect(a.reason.en).toContain('tension')
    expect(a.reason.fa).toContain('تنش')
  })

  it('writes a directive that names the beat and forbids stacking', () => {
    const directive = rhythmDirective(state())
    expect(directive).toContain('RHYTHM')
    expect(directive).toContain('beat for THIS turn')
    expect(directive).toContain('never contradict the ledger')
  })
})

describe('situational action cards', () => {
  it('is compiled from the situation, not from a deck', () => {
    const cards = composeCards(state())
    expect(cards.length).toBeGreaterThanOrEqual(3)
    expect(cards.length).toBeLessThanOrEqual(5)
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length)
    // Every card is bilingual and every prompt is sendable as-is.
    for (const card of cards) {
      expect(card.title.fa).toBeTruthy()
      expect(card.title.en).toBeTruthy()
      expect(card.prompt.fa).toBeTruthy()
      expect(card.prompt.en).toBeTruthy()
    }
  })

  it('names the character who is actually in the room', () => {
    const cards = composeCards(state())
    const talk = cards.find((card) => card.id === 'talk-mira')
    expect(talk).toBeDefined()
    expect(talk?.title.fa).toContain('میرا')
    expect(talk?.description.fa).toContain('موضع')
  })

  it('offers the canteen only when the body needs it', () => {
    const thirsty = composeCards(state())
    expect(thirsty.some((card) => card.id.startsWith('use-') && /آب|canteen/.test(card.title.fa + card.title.en))).toBe(true)

    const quenched = composeCards(
      state((draft) => {
        draft.player.vitals.thirst = 20
      }),
    )
    expect(quenched.some((card) => /قوطی آب|canteen/.test(card.title.fa + card.title.en))).toBe(false)
  })

  it('puts a deadline on the card that carries it', () => {
    const cards = composeCards(
      state((draft) => {
        draft.missions[0] = { ...draft.missions[0]!, expires: { day: 1, time: '12:00' } }
      }),
    )
    const withDeadline = cards.find((card) => card.cost?.fa.includes('مهلت'))
    expect(withDeadline).toBeDefined()
  })

  it('changes when the world changes, without any randomness', () => {
    const before = composeCards(state())
    const after = composeCards(
      state((draft) => {
        draft.scene.threat = 3
        draft.characters = draft.characters.map((character) => ({ ...character, presence: 'gone' }))
      }),
    )
    expect(after.map((card) => card.id)).not.toEqual(before.map((card) => card.id))
    expect(after.some((card) => card.id === 'break-line')).toBe(true)
  })

  it('compiles the same row twice for the same state', () => {
    expect(composeCards(state())).toEqual(composeCards(state()))
  })
})

describe('relationship ledger', () => {
  it('raises stance and trust when the player helps', () => {
    const base = state()
    const next = recordDecisions(base, [
      makeDecision({ characterId: 'mira', kind: 'helped', weight: 2, turn: 3 }),
    ])
    const before = base.relations.find((relation) => relation.id === 'mira')!
    const after = next.relations.find((relation) => relation.id === 'mira')!
    expect(after.stance).toBeGreaterThan(before.stance)
    expect(after.trust).toBeGreaterThan(before.trust)
    expect(next.decisions).toHaveLength(1)
  })

  it('costs more to break a promise than to threaten, and both are remembered', () => {
    const base = state()
    const promised = recordDecisions(base, [
      makeDecision({ characterId: 'mira', kind: 'broke-promise', weight: 3, turn: 4 }),
    ])
    const threatened = recordDecisions(base, [
      makeDecision({ characterId: 'mira', kind: 'threatened', weight: 3, turn: 4 }),
    ])
    const stanceOf = (s: GameState) => s.relations.find((relation) => relation.id === 'mira')!.stance
    expect(stanceOf(promised)).toBeLessThan(stanceOf(threatened))
    expect(promised.decisions[0]!.kind).toBe('broke-promise')
    expect(decisionsAbout(promised, 'mira')[0]!.kind).toBe('broke-promise')
  })

  it('is idempotent for the same act in the same turn', () => {
    const act = makeDecision({ characterId: 'mira', kind: 'lied', weight: 2, turn: 5 })
    const once = recordDecisions(state(), [act])
    const twice = recordDecisions(once, [act])
    expect(twice.decisions).toHaveLength(1)
    expect(twice.relations).toEqual(once.relations)
  })

  it('lets the character own drives modulate how hard an act lands', () => {
    const base = state()
    const gentle = recordDecisions(base, [
      makeDecision({ characterId: 'sgt-karim', kind: 'threatened', weight: 3, turn: 2 }),
    ])
    const scary = recordDecisions(
      { ...base, characters: base.characters.map((character) => character.id === 'sgt-karim' ? { ...character, drives: { ...character.drives, fear: { fa: 'اینکه تنها بماند', en: 'Ending up alone' } } } : character) },
      [makeDecision({ characterId: 'sgt-karim', kind: 'threatened', weight: 3, turn: 2 })],
    )
    const trustOf = (s: GameState) => s.relations.find((relation) => relation.id === 'sgt-karim')!.trust
    expect(trustOf(scary)).toBeLessThan(trustOf(gentle))
  })

  it('reaches the prompt and the sheet as memory, not as a number', () => {
    const next = recordDecisions(state(), [
      makeDecision({ characterId: 'mira', kind: 'ignored', weight: 1, turn: 2 }),
    ])
    const digest = decisionDigest(next, 'fa')
    expect(digest).toContain('mira')
    expect(digest).toContain('نادیده')
    expect(buildSystemPrompt(next)).toContain('RELATIONSHIP LEDGER')

    const line = relationshipLine(next, 'mira', 'fa')
    expect(line).toContain('آخرین کار')
    expect(relationshipLine(next, 'nobody', 'en')).toBe('unknown')
  })

  it('records an act the model proposes through the delta channel', () => {
    const next = applyDelta(state(), {
      decisions: [makeDecision({ characterId: 'mira', kind: 'kept-promise', weight: 3, turn: 1 })],
    })
    expect(next.decisions).toHaveLength(1)
    expect(next.relations.find((relation) => relation.id === 'mira')!.trust).toBeGreaterThan(
      state().relations.find((relation) => relation.id === 'mira')!.trust,
    )
  })
})

describe('turns under the director', () => {
  it('compiles the row from the state the turn produced when the model sends none', async () => {
    const { state: next } = await play(state(), 'به اطراف نگاه می‌کنم.', undefined, {
      transport: async () => ({
        raw: JSON.stringify({ narration: 'چیزی تکان نمی‌خورد.' }),
        source: 'model',
      }),
    })
    expect(next.cards).toHaveLength(3)
  })

  it('keeps the model cards when the model writes them', async () => {
    const card = {
      id: 'custom',
      kind: 'do' as const,
      title: { fa: 'کار', en: 'Act' },
      description: { fa: 'توضیح', en: 'Description' },
      prompt: { fa: 'انجامش می‌دهم.', en: 'I do it.' },
    }
    const { state: next } = await play(state(), 'کاری می‌کنم.', undefined, {
      transport: async () => ({
        raw: JSON.stringify({ narration: 'می‌شود.', delta: { cards: [card] } }),
        source: 'model',
      }),
    })
    // The model's card leads the row; the compiler fills it to three from the
    // state the turn produced, because the row is always three.
    expect(next.cards[0]?.id).toBe('custom')
    expect(next.cards).toHaveLength(3)
  })

  it('lets the offline narrator escalate or breathe with the beat', () => {
    const peak = state((draft) => {
      draft.scene.threat = 2
      draft.turn = 4
      draft.missions = [{ ...thread('water'), expires: { day: 1, time: '04:10' } }]
    })
    const reply = scriptedReply({ state: peak, input: 'می‌روم.' })
    expect(reply.narration.split('\n\n').length).toBeGreaterThan(1)
    expect(reply.delta?.scene?.threat).toBeGreaterThanOrEqual(peak.scene.threat)
    expect(reply.delta?.cards).toBeUndefined()
  })

  it('never writes the same paragraph twice in one session, even when the verb repeats', async () => {
    // The fallback's fixtures are prose, and prose repeats; what keeps a long
    // session readable is that the paragraph around them is read off the state.
    let state = seedState('fa', 77)
    const lines: string[] = []
    for (let index = 0; index < 12; index += 1) {
      const { state: next } = await play(state, 'کار را انجام می‌دهم.', undefined, { now: () => 1000 + index })
      state = next
      lines.push(next.log.filter((entry) => entry.role === 'narrator').at(-1)!.text.fa)
    }
    expect(new Set(lines).size).toBe(lines.length)
  })

  it('records a stated threat as a decision against the present character', () => {
    const reply = scriptedReply({ state: state(), input: 'تهدیدش می‌کنم که حرف بزند.' })
    expect(reply.delta?.decisions?.[0]?.characterId).toBe('mira')
    expect(reply.delta?.decisions?.[0]?.kind).toBe('threatened')
  })
})
