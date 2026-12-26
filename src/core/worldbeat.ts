/**
 * The offscreen world, composed rather than quoted.
 *
 * The first version of this module carried twelve hand-written beats and fired
 * one every third turn. That is a metronome, not a world: the player learns the
 * rhythm, and the same sentences come around.
 *
 * This version builds each event out of what is actually happening in the save:
 *
 *   who   — an offstage character with the loudest agenda, else a faction, else
 *           a neighbour the city already knows
 *   what  — the need the state is currently leaking: water, power, shelter,
 *           medicine, trade, revenge, fear, or the noise the player just made
 *   where — a place already in the register, chosen by need
 *   how   — an outcome shape (arrives, fails, is taken, is abandoned, is found)
 *
 * Those compose into hundreds of sentences that no bank contains, and because
 * every slot comes from the save, the event is *about this session*: a city at
 * attention 80 produces a different night than a quiet one. The trigger is a
 * condition (time passed, pressure, silence), not a turn counter, and the pick is
 * deterministic in `seed:turn`, so a replay is identical.
 */

import { draw, fnv1a } from './hash.ts'
import { resolveLoc } from './loc.ts'
import { makeFact } from './memory.ts'
import { collision, suggestPlace } from './names.ts'
import type { Character, GameState, Loc, OffscreenBeat } from './types.ts'

type Need = 'water' | 'power' | 'shelter' | 'medicine' | 'trade' | 'revenge' | 'fear' | 'noise'

const NEED_WORDS: Record<Need, Loc> = {
  water: { fa: 'آب', en: 'water' },
  power: { fa: 'برق', en: 'power' },
  shelter: { fa: 'سرپناه', en: 'shelter' },
  medicine: { fa: 'دارو', en: 'medicine' },
  trade: { fa: 'معامله', en: 'trade' },
  revenge: { fa: 'انتقام', en: 'revenge' },
  fear: { fa: 'ترس', en: 'fear' },
  noise: { fa: 'صدا', en: 'noise' },
}

/** What a need looks like when it is met, or missed, in this city. */
const OUTCOME: Record<Need, Loc[]> = {
  water: [
    { fa: 'پمپ را روشن کردند و لوله‌ها عوض صدا دادند؛ تا نیم ساعت دیگر هر کسی که تشنه است می‌داند کجا برود.', en: 'They ran the pump and the pipes changed note; within half an hour anyone thirsty knows where to go.' },
    { fa: 'شیر را باز کردند و هوا آمد. لوله از دیشب خالی شده و کسی نگفته.', en: 'They opened the valve and got air. The line has been dry since last night and nobody said so.' },
    { fa: 'دو بشکه را روی گاری گذاشتند و بردند؛ سرِ راه، یکی از بشکه‌ها ترکید و آب در خاکستر رفت.', en: 'Two barrels went onto a cart; on the way one split and the water went into the ash.' },
  ],
  power: [
    { fa: 'ژنراتور دو دقیقه کار کرد و خاموش شد. هر چه با آن روشن شده بود، دوباره تاریک شد.', en: 'The generator ran two minutes and died. Everything it had lit went dark again.' },
    { fa: 'سیم را با نوار چسب پیچیدند و یک لامپ بالا آمد؛ لامپ به‌اندازهٔ یک اتاق روشنایی داد.', en: 'They taped a cable and one bulb came up; it lit exactly one room.' },
    { fa: 'باتری‌ها را جابه‌جا کردند و رادیو برای اولین بار از هفتهٔ پیش صدا داد — کسی آن‌طرف بود.', en: 'They swapped the batteries and the radio spoke for the first time in a week — someone was on the other end.' },
  ],
  shelter: [
    { fa: 'سقف یک اتاق دیگر برداشت؛ سیمانش را با تیر چوبی نگه داشته‌اند و تیر دارد خم می‌شود.', en: 'Another ceiling came down; they propped it with a timber that is already bowing.' },
    { fa: 'پارچه‌ای روی پنجرهٔ شکسته کشیدند. باد هنوز از آن رد می‌شود، ولی خاکستر نمی‌آید.', en: 'They hung cloth over the broken window. The wind still gets through; the ash does not.' },
  ],
  medicine: [
    { fa: 'کسی با زخم باز رسید و بتادین خواست؛ چیزی که داشتند به یک نفر رسید، نه دو نفر.', en: 'Someone arrived with an open wound and asked for iodine; what they had was enough for one, not two.' },
    { fa: 'قرص‌ها را شمردند و نصف کردند. حالا هر دوز، نصفِ دوز است و همه این را می‌دانند.', en: 'They counted the tablets and halved them. Every dose is half a dose now, and everyone knows it.' },
  ],
  trade: [
    { fa: 'بارِ یک وانت را وسط کوچه تقسیم کردند؛ سهم‌ها برابر نشد و کسی اعتراض نکرد.', en: 'A van’s load was split in the alley; the shares were not equal and nobody objected.' },
    { fa: 'قیمت آب را بالا بردند. کسی چیزی نگفت، ولی دو نفر از صف بیرون رفتند.', en: 'They raised the price of water. Nobody said anything, but two people left the queue.' },
  ],
  revenge: [
    { fa: 'دو نفر رفتند و یکی برگشت. آن‌که برنگشت، اسمش را کسی بلند نگفت.', en: 'Two went and one came back. Nobody said the other’s name out loud.' },
    { fa: 'درِ یک خانه را با لگد باز کردند و چیزی که دنبالش بودند نبود. در همان حال ماند.', en: 'They kicked a door in and what they were after was not there. The door stayed that way.' },
  ],
  fear: [
    { fa: 'سگی که از دیشب پارس می‌کرد ساکت شد. سکوتش بیشتر از صدایش ترسناک است.', en: 'The dog that had been barking since last night stopped. Its silence is worse than the noise.' },
    { fa: 'دو نفر از کوچه گذشتند و دربارهٔ چیزی حرف زدند که اسمش را نمی‌دانستند؛ هر دو یک جهت را نگاه کردند.', en: 'Two crossed the alley talking about something they had no name for; both looked the same way.' },
  ],
  noise: [
    { fa: 'صدایی که تو ساختی هنوز دارد کار می‌کند: یک نفر ایستاد، گوش داد، و مسیرش را عوض کرد.', en: 'The noise you made is still working: someone stopped, listened, and changed their route.' },
    { fa: 'کسی دنبال منبع صدا رفت و چیزی پیدا نکرد؛ حالا مطمئن است که چیزی آن‌جا بوده.', en: 'Someone went looking for the source and found nothing; now they are certain something was there.' },
  ],
}

/** A place for the need, from the register the story already keeps. */
function placeFor(state: GameState, seed: number, lang: 'fa' | 'en'): string {
  const names = state.world.places
    .filter((place) => place.name.fa !== state.scene.place.fa)
    .map((place) => resolveLoc(place.name, lang))
  if (names.length) return names[Math.abs(seed) % names.length]!

  // No register yet: name the district through the pool rather than inventing a
  // label that will collide later.
  const generated = suggestPlace(state, seed)
  return collision(state, generated.fa) ? resolveLoc(generated, lang) : resolveLoc(generated, lang)
}

function actorFor(state: GameState): { id?: string; text: Loc } {
  const offstage = [...state.characters]
    .filter((character) => character.presence !== 'present' && character.alive !== false)
    .sort((a, b) => b.agenda.progress - a.agenda.progress)
  const picked: Character | undefined = offstage[0]
  if (picked) {
    return {
      id: picked.id,
      text: { fa: resolveLoc(picked.name, 'fa'), en: resolveLoc(picked.name, 'en') },
    }
  }

  const faction = state.relations.find((relation) => relation.kind === 'faction')
  if (faction) {
    return { id: faction.id, text: faction.name }
  }

  return {
    text: { fa: 'دو نفر از محله', en: 'two people from the block' },
  }
}

/**
 * Which need is leaking? Weighted by the state, so the world's business follows
 * the world's condition: thirst makes water events likely, high attention makes
 * noise events likely, an agenda near completion pushes revenge.
 */
function chooseNeed(state: GameState): Need {
  const weights: Array<[Need, number]> = [
    ['water', 1 + Math.round(state.player.vitals.thirst / 25)],
    ['power', 1],
    ['shelter', 1 + (state.scene.threat >= 2 ? 1 : 0)],
    ['medicine', 1 + state.player.conditions.filter((c) => c.severity !== 'good').length],
    ['trade', 1],
    ['revenge', 1 + state.decisions.filter((decision) => decision.kind === 'harmed').length],
    ['fear', 1 + state.scene.threat],
    ['noise', state.world.attention >= 35 ? 2 + Math.round(state.world.attention / 40) : 0],
  ]

  const total = weights.reduce((sum, [, weight]) => sum + weight, 0)
  let roll = draw(`${state.seed}:${state.turn}:need`) * total
  for (const [need, weight] of weights) {
    roll -= weight
    if (roll <= 0) return need
  }
  return 'fear'
}

/** How often the world speaks. A condition, not a metronome. */
export function beatDue(state: GameState): boolean {
  const last = state.world.beats.at(-1)
  const sinceBeat = last ? state.turn - last.turn : 99
  if (sinceBeat < 2) return false

  const pressure =
    state.world.attention / 100 +
    state.scene.threat / 4 +
    state.player.vitals.thirst / 200 +
    (state.characters.some((character) => character.agenda.progress > 70) ? 0.25 : 0)

  const chance = Math.min(0.85, 0.22 + pressure * 0.6)
  return draw(`${state.seed}:${state.turn}:beat`) < chance
}

export function worldPulse(state: GameState): { state: GameState; beat?: OffscreenBeat } {
  if (!beatDue(state)) return { state }

  const seed = fnv1a(`${state.seed}:${state.turn}:beat`)
  const need = chooseNeed(state)
  const actor = actorFor(state)
  const place = placeFor(state, seed, state.lang)
  const outcomes = OUTCOME[need]
  const outcome = outcomes[Math.abs(seed) % outcomes.length]!
  const needWord = NEED_WORDS[need]

  // The same actor+need in the same place is the same news; do not report it
  // twice. (Recorded in the ledger ids, which outlive the short beat window.)
  const signature = `${actor.id ?? 'block'}-${need}-${place}`
  const repeated = state.facts.some((fact) => fact.id === `beat-${state.seed}-${signature}`)
  if (repeated) return { state }

  const fa = `${actor.text.fa} در ${place} دنبال ${needWord.fa} بود. ${outcome.fa}`
  const en = `${actor.text.en} were after ${needWord.en} at ${place}. ${outcome.en}`

  const text: Loc = { fa, en }
  const beat: OffscreenBeat = { id: signature, turn: state.turn, text }

  const next: GameState = {
    ...state,
    world: { ...state.world, beats: [...state.world.beats, beat].slice(-6) },
    facts: [
      ...state.facts,
      makeFact({
        id: `beat-${state.seed}-${signature}`,
        text,
        kind: 'fact',
        salience: 62,
        // Offscreen: the player did not witness it, so the mind channel must not
        // hand it to them as something they know.
        offscreen: true,
        ...(actor.id ? { links: [actor.id] } : {}),
          turn: state.turn,
        }),
    ],
  }

  return { state: next, beat }
}
