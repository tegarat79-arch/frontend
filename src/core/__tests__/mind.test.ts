import { describe, expect, it } from 'vitest'
import { seedState } from '../content.ts'
import { directoryPeople, directoryPlaces, rememberPlace } from '../directory.ts'
import { applyOrigin, makeOrigin } from '../origin.ts'
import { levelOf } from '../skills.ts'
import { buildSystemPrompt } from '../prompt.ts'
import { assessAttempt } from '../resolve.ts'
import { readTask, skillsFromOrigin } from '../skills.ts'
import { runTurn } from '../turn.ts'
import type { Character, GameState } from '../types.ts'

const base = () => seedState('fa', 21)

const engineer = () =>
  applyOrigin(
    base(),
    makeOrigin(
      {
        name: 'سارا',
        temperament: 'آرام و دقیق',
        looks: 'لاغر، جای سوختگی روی دست راست',
        past: 'ده سال مهندس سازه بودم و پل‌های حومه را من حساب می‌کردم.',
        context: 'برای پیدا کردن برادرم آمده‌ام.',
      },
      1,
    ),
  )

describe('competence is earned, not declared', () => {
  it('reads a trade out of the origin form and gives it a figure on the 0–20 scale', () => {
    const state = engineer()
    const technical = state.player.skills.find((skill) => skill.id === 'technical')
    expect(technical?.level).toBeGreaterThanOrEqual(10)
    expect(technical?.level).toBeLessThanOrEqual(20)
    // A trade is more than its headline: the résumé also leaves a second hand.
    expect(state.player.skills.some((skill) => skill.id === 'mechanical')).toBe(true)
  })

  it('refuses professional work the character was never trained for', () => {
    const farmer = applyOrigin(
      base(),
      makeOrigin(
        {
          name: 'حسن',
          temperament: 'صبور',
          looks: 'دست‌های ترک‌خورده',
          past: 'کشاورز بودم؛ گندم می‌کاشتم.',
          context: 'آب را باید پیدا کنم.',
        },
        1,
      ),
    )
    // The exact phrasing a player typed in a real session: it must be read as
    // structural work, not as a generic effort.
    const task = readTask(farmer, 'ستون‌های سقف این انبار را حساب می‌کنم تا ببینم می‌توانم بالا بروم.')
    expect(task?.refusal).toBe(true)

    const attempt = assessAttempt(farmer, 'ستون‌های سقف این انبار را حساب می‌کنم تا ببینم می‌توانم بالا بروم.')
    // Untrained structural work is not a long shot: it is a different job.
    expect(attempt.odds).toBeLessThanOrEqual(0.14)
    expect(attempt.modifiers.some((modifier) => modifier.label.fa.includes('بلد نیستی'))).toBe(true)

    const engineerAttempt = assessAttempt(
      engineer(),
      'ستون‌های سقف این انبار را حساب می‌کنم تا ببینم می‌توانم بالا بروم.',
    )
    expect(engineerAttempt.odds).toBeGreaterThan(attempt.odds)
  })

  it('grows only by practising on screen', async () => {
    const state = engineer()
    const before = state.player.skills.find((skill) => skill.id === 'technical')!
    let next: GameState = state
    for (let index = 0; index < 6; index += 1) {
      next = (await runTurn(next, 'ستون‌های سقف انبار را حساب می‌کنم تا بالا بروم.')).state
    }
    const after = next.player.skills.find((skill) => skill.id === 'technical')!
    expect(after.level + after.practice / 100).toBeGreaterThan(before.level + before.practice / 100)
  })

  it('does not hand weapons training to a rifle on turn one', () => {
    const state = base()
    expect(state.player.skills.find((skill) => skill.id === 'shooting')).toBeUndefined()
    expect(levelOf(state, 'shooting')).toBe(0)
    expect(skillsFromOrigin('مهندس سازه', 'fa').some((skill) => skill.id === 'technical')).toBe(true)
  })
})

describe('the mind channel only knows what the head contains', () => {
  it('receives the character, the trade and the facts — not the offscreen world', async () => {
    const state = engineer()
    const played = (await runTurn(state, 'به صداها گوش می‌دهم.')).state
    const mind = buildSystemPrompt(played, 'mind')
    expect(mind).toContain('INNER VOICE')
    expect(mind).toContain('WHAT THEY DO NOT KNOW')
    expect(mind).toContain('پل‌های حومه')
    expect(mind).toContain('COMPETENCE')
    // The world's private business must not leak into the head.
    expect(mind).not.toContain('WORLD NOW')
    for (const beat of played.world.beats) expect(mind).not.toContain(beat.text.fa)
  })

  it('answers in the player’s own words, not as a fortune teller', async () => {
    const state = engineer()
    const { result } = await runTurn(state, 'چرا نمی‌توانم تصمیم بگیرم؟', undefined, { channel: 'mind' })
    const text = result.reply.narration
    expect(text.length).toBeGreaterThan(40)
    // It may quote the character's own past or the scored facts, never a scene event.
    expect(text).toMatch(/پل|مهندس|سازه|آرام|لاغر|می‌دانی/)
    // No doubled punctuation where the origin text meets the template.
    expect(text).not.toMatch(/\.\.|  /)
  })
})

describe('the directory', () => {
  it('gives every person a stable number, a score out of ten and a colour', () => {
    const state = base()
    const people = directoryPeople(state, 'fa')
    expect(people.length).toBeGreaterThanOrEqual(2)
    const numbers = people.map((person) => person.number)
    expect(new Set(numbers).size).toBe(numbers.length)
    for (const person of people) {
      expect(person.score).toBeGreaterThanOrEqual(0)
      expect(person.score).toBeLessThanOrEqual(10)
      expect(['black', 'red', 'green', 'blue', 'grey']).toContain(person.colour)
    }
    // The companion is here, so she is reachable and green.
    const mira = people.find((person) => person.key === 'mira')!
    expect(mira.colour).toBe('green')
    expect(mira.reachable).toBe(true)
    expect(mira.score).toBeGreaterThanOrEqual(6)
  })

  it('paints the dead black, enemies red and allies blue', () => {
    const state = base()
    const withAbsentAlly: GameState = {
      ...state,
      characters: [
        ...state.characters.map((character): Character =>
          character.id === 'mira' ? { ...character, presence: 'offstage', proximity: 'far' } : character,
        ),
        {
          ...(state.characters[0] as Character),
          id: 'enemy-one',
          name: { fa: 'ابو سعید', en: 'Abu Saeed' },
          surname: { fa: 'حلبی', en: 'Halabi' },
          proximity: 'far',
          presence: 'offstage',
        },
        {
          ...(state.characters[0] as Character),
          id: 'dead-one',
          name: { fa: 'نادر', en: 'Nader' },
          alive: false,
          presence: 'gone',
        },
      ],
      relations: [
        ...state.relations,
        { id: 'enemy-one', name: { fa: 'ابو سعید', en: 'Abu Saeed' }, kind: 'person', stance: -90, trust: -40 },
      ],
    }

    const people = directoryPeople(withAbsentAlly, 'fa')
    expect(people.find((person) => person.key === 'dead-one')!.colour).toBe('black')
    expect(people.find((person) => person.key === 'enemy-one')!.colour).toBe('red')
    expect(people.find((person) => person.key === 'enemy-one')!.score).toBeLessThanOrEqual(1)
    expect(people.find((person) => person.key === 'mira')!.colour).toBe('blue')
    // A surname is shown only because it is known.
    expect(people.find((person) => person.key === 'enemy-one')!.name.fa).toContain('حلبی')
  })

  it('lists places, marks the current one, and records new ones as you move', async () => {
    const state = base()
    const before = directoryPlaces(state)
    expect(before.filter((place) => place.current)).toHaveLength(1)
    expect(before.find((place) => place.current)!.name.fa).toBe(state.scene.place.fa)

    let next = state
    for (let index = 0; index < 4; index += 1) {
      next = (await runTurn(next, 'راه می‌افتم سمت مخزن شرقی.')).state
    }
    next = rememberPlace({ ...next, scene: { ...next.scene, place: { fa: 'بازار سوخته', en: 'Burnt market' } } })
    const after = directoryPlaces(next)
    expect(after.length).toBeGreaterThanOrEqual(before.length)
    expect(after.find((place) => place.name.fa === 'بازار سوخته')?.current).toBe(true)
    expect(after.filter((place) => place.current)).toHaveLength(1)
  })

  it('puts a stranger the player turned to into the people list', async () => {
    const state = base()
    const { state: after } = await runTurn(state, 'به آن مرد که کنار بشکه ایستاده نگاه می‌کنم.')
    const people = directoryPeople(after, 'fa')
    const stranger = people.find((person) => person.key.startsWith('stranger-'))
    expect(stranger).toBeDefined()
    // Unnamed until a name is earned, and reachable because they are here.
    expect(stranger!.name.fa).toBe('ناشناس')
    expect(stranger!.colour).toBe('green')
  })
})
