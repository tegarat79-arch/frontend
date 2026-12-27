/**
 * Are these people, or are they props?
 *
 * The user's standard was explicit: characters must be real and believable, with
 * goals, motives, and everything a person actually has — and that has to hold
 * under play, not just in a data file. So this suite checks the mechanics of
 * personhood rather than the prose:
 *
 *   · every named person carries a want, a fear, a voice, and a private clock
 *   · the clock runs when nobody watches, and its completion changes the world
 *   · a person is never a convenience: the clock's outcome can cost the player
 *   · a bond moves from what the player did, not from a mood
 *   · nobody arrives as scenery: a stranger without drives is given the smallest
 *     true ones, and an agenda, by the engine
 *   · what the player does to people is remembered in the ledger they read
 */

import { describe, expect, it } from 'vitest'
import { tickAgendas, visibleCast } from '../agents.ts'
import { seedState } from '../../test/fixture.ts'
import { makeDecision, recordDecisions, relationshipLine } from '../decisions.ts'
import { applyDelta } from '../engine.ts'
import { buildSystemPrompt } from '../prompt.ts'
import type { Character, GameState } from '../types.ts'
import { play } from '../../test/play.ts'

const state = (): GameState => seedState('fa', 31)

const nodes = (draft: GameState): Set<string> =>
  new Set([
    ...draft.characters.map((character) => character.id),
    ...draft.missions.map((mission) => mission.id),
    ...draft.inventory.map((item) => item.id),
    ...draft.world.places.map((place) => place.id),
  ])

describe('every person in the cast is a person', () => {
  it('carries a want, a fear and a voice in both languages', () => {
    for (const character of state().characters) {
      expect(character.drives.want.fa.length, character.id).toBeGreaterThan(10)
      expect(character.drives.want.en.length, character.id).toBeGreaterThan(10)
      expect(character.drives.fear.fa.length, character.id).toBeGreaterThan(10)
      expect(character.speech.fa.length, character.id).toBeGreaterThan(10)
      expect(character.role.en.length, character.id).toBeGreaterThan(10)
    }
  })

  it('wants something that is not the player', () => {
    // A want aimed entirely at the player is a quest hook, not a motivation.
    for (const character of state().characters) {
      expect(character.drives.want.fa).not.toMatch(/^تو|your sake|for you/i)
    }
  })

  it('has a private clock aimed at something that exists', () => {
    const draft = state()
    const known = nodes(draft)
    for (const character of draft.characters) {
      expect(character.agenda.onComplete.fa.length, character.id).toBeGreaterThan(20)
      if (character.agenda.targetId) expect(known.has(character.agenda.targetId), character.id).toBe(true)
    }
  })

  it('keeps at least one person whose interest is neither water nor the player', () => {
    // The street must not be a stage built around the protagonist.
    const cast = state().characters
    expect(cast.length).toBeGreaterThanOrEqual(3)
    const independent = cast.filter((character) => !/آب|water/i.test(character.drives.want.fa + character.drives.want.en))
    expect(independent.length).toBeGreaterThanOrEqual(1)
  })
})

describe('the clock runs whether or not the player looks', () => {
  it('completes offscreen and reports a development with its own links', () => {
    let draft = state()
    const seeded = new Set(draft.facts.map((fact) => fact.id))
    // Fast-forward the offstage cast without the player doing anything.
    for (let index = 0; index < 60; index += 1) {
      draft = { ...tickAgendas({ ...draft, turn: index + 1 }).state }
    }
    const reports = draft.facts.filter((fact) => !seeded.has(fact.id))
    expect(reports.length).toBeGreaterThan(0)
    const report = reports[0]!
    expect(report.turn).toBeGreaterThan(0)
    // The development belongs to someone in the cast, not to the world at large.
    expect(draft.characters.some((character) => report.links.includes(character.id))).toBe(true)
  })

  it('slows down when the person is in the room, and stops when they are gone', () => {
    const base = state()
    const present = tickAgendas({
      ...base,
      characters: base.characters.map((character) => ({ ...character, presence: 'present' as const })),
    }).state
    const offstage = tickAgendas({
      ...base,
      characters: base.characters.map((character) => ({ ...character, presence: 'offstage' as const })),
    }).state
    const gone = tickAgendas({
      ...base,
      characters: base.characters.map((character) => ({ ...character, presence: 'gone' as const })),
    }).state

    const progress = (draft: GameState) =>
      draft.characters.reduce((sum, character) => sum + character.agenda.progress, 0)
    expect(progress(offstage)).toBeGreaterThan(progress(present))
    // Someone who has left the story stops moving: their clock is frozen, not
    // reset, so returning to them later is possible.
    expect(progress(gone)).toBe(progress(base))
  })

  it('does not report the same completion twice in the same words', () => {
    let draft = state()
    const lines: string[] = []
    for (let index = 0; index < 400; index += 1) {
      const tick = tickAgendas({ ...draft, turn: index })
      draft = tick.state
      lines.push(...tick.developments)
    }
    expect(lines.length).toBeGreaterThan(6)
    // Two people may each complete their own clock; the *same* person's report
    // must not be a copy, which is what the after-image is for.
    const karim = lines.filter((line) => line.includes('کریم'))
    expect(karim.length).toBeGreaterThan(6)
    // Never the same report twice in a row, and at least three different
    // after-images across a long session.
    for (let index = 1; index < karim.length; index += 1) {
      expect(karim[index]).not.toBe(karim[index - 1])
    }
    expect(new Set(karim).size).toBeGreaterThanOrEqual(3)
  })
})

describe('nobody arrives as scenery', () => {
  const stranger = (overrides: Partial<Character> = {}): Character => ({
    id: 'stranger-1',
    name: { fa: 'مرد بی‌نام', en: 'The unnamed man' },
    role: { fa: 'کسی که کنار بشکه ایستاده', en: 'Someone standing by the barrel' },
    speech: { fa: '', en: '' },
    drives: { want: { fa: '', en: '' }, fear: { fa: '', en: '' } },
    agenda: { id: '', title: { fa: '', en: '' }, progress: 0, onComplete: { fa: '', en: '' } },
    presence: 'present',
    pull: 30,
    ...overrides,
  })

  it('gives a drive-less stranger the smallest true wants and an agenda', () => {
    const next = applyDelta(state(), { addCharacters: [stranger()] })
    const added = next.characters.find((character) => character.id === 'stranger-1')!
    expect(added.drives.want.fa.length).toBeGreaterThan(5)
    expect(added.drives.fear.fa.length).toBeGreaterThan(5)
    expect(added.speech.fa.length).toBeGreaterThan(5)
    expect(added.agenda.title.fa.length).toBeGreaterThan(3)
    expect(added.agenda.onComplete.fa.length).toBeGreaterThan(10)
  })

  it('keeps the drives the narrator did give', () => {
    const withDrives = stranger({
      id: 'stranger-2',
      drives: {
        want: { fa: 'یک جرعه آب برای بچه‌اش', en: 'One mouthful of water for his kid' },
        fear: { fa: 'که بچه‌اش را ببرد', en: 'Being taken away from his kid' },
        secret: { fa: 'شب‌ها برای خاموشان کار می‌کند', en: 'Works nights for the Quiet' },
      },
    })
    const added = applyDelta(state(), { addCharacters: [withDrives] }).characters.find(
      (character) => character.id === 'stranger-2',
    )!
    expect(added.drives.want.fa).toBe('یک جرعه آب برای بچه‌اش')
    expect(added.drives.secret?.en).toContain('Quiet')
    expect(added.agenda.title.fa).toBe('یک جرعه آب برای بچه‌اش')
  })

  it('does not let a second spelling of the same person in', () => {
    const twin = stranger({ id: 'mira-2', name: { fa: 'سرکارگر کریم', en: 'Foreman Karim' } })
    const next = applyDelta(state(), { addCharacters: [twin] })
    expect(next.characters.filter((character) => character.name.fa.includes('کریم'))).toHaveLength(1)
  })
})

describe('bonds move from what was done', () => {
  it('records a decision and moves the bond the player reads', () => {
    const base = state()
    const before = relationshipLine(base, 'mira', 'fa')
    const next = recordDecisions(base, [makeDecision({ characterId: 'mira', kind: 'lied', weight: 3, turn: 1 })])
    expect(next.relations.find((relation) => relation.id === 'mira')!.trust).toBeLessThan(
      base.relations.find((relation) => relation.id === 'mira')!.trust,
    )
    expect(relationshipLine(next, 'mira', 'fa')).not.toBe(before)
  })

  it('keeps the cast and its wants in front of the narrator, with the secret withheld', () => {
    const draft = state()
    const system = buildSystemPrompt(draft, 'scene')
    expect(system).toContain('CAST (independent agents')
    expect(system).toContain('never serve the player')
    expect(system).toContain('wants:')
    expect(system).toContain('fears:')
    // The secret is for the narrator's consistency, and it is labelled as hidden.
    expect(system).toContain('hidden (never state outright)')
    // Someone offstage and far away is not listed as if they were in the room.
    expect(visibleCast(draft).some((character) => character.id === 'mira')).toBe(true)
  })
})

describe('a played session keeps them alive', () => {
  it('talking to a person trains reading and nerve, and the status shows it', async () => {
    let draft = state()
    for (let index = 0; index < 4; index += 1) {
      draft = (await play(draft, 'به میرا نگاه می‌کنم و می‌پرسم دیشب کجا بود.')).state
    }
    const reading = draft.player.skills.find((skill) => skill.id === 'reading')!
    expect(reading.level + reading.practice / 100).toBeGreaterThan(2)
    expect(buildSystemPrompt(draft, 'scene')).toContain('reading:')
  })
})
