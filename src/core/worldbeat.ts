/**
 * The world does not wait for the player.
 *
 * Every few turns something happens offscreen — a pump dies, a patrol burns a
 * house, a dog stops barking, a generator coughs. These beats are deterministic
 * (seed + turn), never repeat inside a session, and are recorded as facts so the
 * narrator can weave them in. This is the cheapest honest way to answer "why am
 * I the centre of this world?" — the answer is: you are not, the clock is.
 */

import { fnv1a } from './hash.ts'
import { makeFact } from './memory.ts'
import type { GameState, Loc, OffscreenBeat } from './types.ts'

/** Twelve small, physical, consequential things. No cosmic announcements. */
export const BEAT_BANK: ReadonlyArray<Loc> = [
  {
    fa: 'مخزن شرقی، در دو کوچه‌ای اینجا، پمپش را روشن کرده‌اند. آب که بالا می‌آید، صدای لوله‌ها عوض می‌شود — و هر کس دیگری هم که تشنه است، همان صدا را می‌شنود.',
    en: 'Two streets over, the east reservoir has its pump running. As the water climbs, the pipes change note — and anyone else who is thirsty hears the same thing you do.',
  },
  {
    fa: 'یک خانه در محلهٔ شرقی سوخت؛ بدون شلیک، فقط سوخت. دودش از این‌جا بوی پلاستیک می‌دهد و تا صبح کسی خاموشش نمی‌کند.',
    en: 'A house in the eastern block burned; no shots, it simply burned. The smoke smells of plastic from here, and nobody will put it out before morning.',
  },
  {
    fa: 'سگی که از دیشب پارس می‌کرد، همین حالا ساکت شد. سگ‌ها به چیزی که حرکت کرده پارس می‌کنند و به چیزی که ایستاده، نه.',
    en: 'The dog that had been barking since last night has just stopped. Dogs bark at what moves, not at what stands still.',
  },
  {
    fa: 'ژنراتور بیمارستانِ سوخته دوباره روشن شد و یک دقیقه کار کرد، بعد خاموش شد و چراغ‌هایش را با خودش برد. کسی آن‌جا برق ندارد.',
    en: 'The burned hospital’s generator caught, ran for a minute, and died, taking its lights with it. Someone over there has no power.',
  },
  {
    fa: 'یک ماشین در سرِ خیابان دور زد — آهسته، دو بار، بی‌آنکه چراغش را روشن کند. کسی مسیرها را می‌شناسد که تو نمی‌شناسی.',
    en: 'A car turned at the end of the street — slowly, twice, without lights. Someone knows these routes that you do not.',
  },
  {
    fa: 'در ترمینال، سقف یک تکهٔ دیگر از سیمانش را روی زمین گذاشت. خاکستری که بلند شد، تا نیم ساعت در هوا می‌ماند.',
    en: 'In the terminal another slab of ceiling let go. The ash it raised will hang in the air for half an hour.',
  },
  {
    fa: 'کسی روی دیوارِ روبه‌رو چیزی نوشت و رفت. خط خطاست، ولی اسم نیست — شماره است.',
    en: 'Someone wrote on the wall opposite and left. The hand shakes, but it is not a name — it is a number.',
  },
  {
    fa: 'بارانِ خاکستری شروع شد: قطرات آن‌قدر کم که فقط وقتی روی صورتت جمع شود می‌فهمی. لباس‌ها سنگین‌تر می‌شوند و اسلحه‌ها خیس.',
    en: 'Ash rain starts: so sparse you only notice when it collects on your face. Clothes get heavier and weapons get wet.',
  },
  {
    fa: 'دو نفر از کوچه گذشتند و دربارهٔ آب حرف می‌زدند؛ نه با تو، نه برای تو. یکی گفت: «تا فردا صبح» و دیگری چیزی نگفت.',
    en: 'Two people crossed the alley talking about water; not to you, not for you. One said “by morning”, and the other said nothing.',
  },
  {
    fa: 'یک شیشه در طبقهٔ دوم شکست. نه باد بود، نه چیزی که دیده باشی — فقط صدا، و بعد سکوتِ کسی که منتظر می‌ماند.',
    en: 'A window broke on the second floor. Not wind, not anything you saw — just the sound, and then the quiet of someone who waits.',
  },
  {
    fa: 'چراغ‌های خیابانِ اصلی، چهار بلوک آن‌طرف‌تر، برای اولین بار از هفتهٔ پیش روشن شدند. هرکس آن‌جا باشد، حالا دیده می‌شود.',
    en: 'The main street, four blocks over, has lights on it for the first time in a week. Whoever is over there can now be seen.',
  },
  {
    fa: 'یک نفر روی پشت‌بام سوت زد: دو کوتاه، یک بلند. بعد از آن، صدای قدم‌هایی که دور می‌شوند.',
    en: 'Someone whistled from a rooftop: two short, one long. After it, footsteps going away.',
  },
]

/** How often the offscreen clock ticks, in turns. */
const PULSE = 3

/**
 * One beat at a time, never repeated inside the same save. The pick is keyed on
 * seed+turn so a replay produces the identical world.
 */
export function worldPulse(state: GameState): { state: GameState; beat?: OffscreenBeat } {
  if (state.turn < PULSE || state.turn % PULSE !== 2) return { state }

  // Usage is recorded in the ledger, not only in the short prompt window, so a
  // beat cannot come back around once it has fallen out of the last-six list.
  const used = new Set<string>()
  for (const fact of state.facts) {
    if (fact.id.startsWith(`beat-${state.seed}-`)) used.add(fact.id.slice(`beat-${state.seed}-`.length))
  }
  for (const beat of state.world.beats) used.add(beat.id)
  const pickIndex = (offset: number) =>
    fnv1a(`${state.seed}:${state.turn}:${offset}`) % BEAT_BANK.length

  let chosen = -1
  for (let offset = 0; offset < BEAT_BANK.length; offset += 1) {
    const index = pickIndex(offset)
    if (!used.has(`beat-${index}`) && !used.has(String(index))) {
      chosen = index
      break
    }
  }
  if (chosen < 0) return { state }

  const text = BEAT_BANK[chosen]!
  const beat: OffscreenBeat = { id: `beat-${chosen}`, turn: state.turn, text }

  const next: GameState = {
    ...state,
    world: { ...state.world, beats: [...state.world.beats, beat].slice(-6) },
    facts: [
      ...state.facts,
      makeFact({
        id: `beat-${state.seed}-${chosen}`,
        text,
        kind: 'fact',
        salience: 66,
      }),
    ],
  }

  return { state: next, beat }
}
