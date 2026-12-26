/**
 * The offline narrator.
 *
 * Two jobs: it keeps the game playable when no model is reachable (sandboxes,
 * offline machines, a missing key), and it is the fixture the turn pipeline is
 * tested against, because it is deterministic for a given seed.
 */

import { makeFact } from './memory.ts'
import type { ActionCard, Channel, GameState, Item, NarratorReply } from './types.ts'

const PLACES = {
  terminal: { fa: 'ترمینال متروک', en: 'Dead terminal' },
  alley: { fa: 'کوچهٔ پشتی', en: 'Back alley' },
  reservoir: { fa: 'مخزن شرقی', en: 'East reservoir' },
  market: { fa: 'بازار سوخته', en: 'Burnt market' },
} as const

type Line = { fa: string; en: string }

/** The mind channel: shorter, more intimate, always ends on a question. */
const MIND_LINES: ReadonlyArray<Line> = [
  {
    fa: 'می‌نشینی و به خودت گوش می‌دهی. سه چیز را می‌دانی و هیچ‌کدام را نتوانسته‌ای به هم وصل کنی: زخم مچ، سکوت میرا، و آن سه بار صدای موتور. هر سه یک شب را نشان می‌دهند.\n\nسؤالی که از آن فرار می‌کنی این است: آن شب تو کجا بودی؟',
    en: 'You sit and listen to yourself. You know three things and have joined none of them: the wrist, Mira\'s silence, and the engine three times. All three point at one night.\n\nThe question you keep stepping around is: where were you that night?',
  },
  {
    fa: 'یک چیز را بلند می‌گویی، فقط برای اینکه بشنوی چقدر احمقانه است. صدایش در سرت می‌شکند و برنمی‌گردد. بعد فکر می‌کنی: اگر میرا راست می‌گفت، پس چه کسی دروغ گفت؟',
    en: 'You say one thing out loud, just to hear how stupid it sounds. The sound breaks in your head and does not come back. Then: if Mira was telling the truth, who was lying?',
  },
  {
    fa: 'خستگی مثل لایه‌ای روی فکرهایت نشسته. می‌شماری چند نفر در این شهر اسم واقعی‌ات را می‌دانند. به دو نفر می‌رسی و از دومی مطمئن نیستی.\n\nکدام‌یک از آن دو به کریم چیزی گفته است؟',
    en: 'Tiredness sits on your thinking like a film. You count how many people in this city know your real name. You get to two, and you are not certain about the second.\n\nWhich of those two has told Karim something?',
  },
]

const LINES: Record<'observe' | 'move' | 'say' | 'use' | 'do', ReadonlyArray<Line>> = {
  observe: [
    {
      fa: 'بی‌حرکت می‌مانی و گوش می‌دهی. زیر صدای باد، چیزی هست که منظم نیست: یک تق‌تق فلزی، با فاصله‌های برابر. از سمت شرق می‌آید و هر بار یک قدم نزدیک‌تر است.',
      en: 'You stay still and listen. Under the wind there is something irregular: a metallic tap, evenly spaced. It comes from the east, and each round is one step closer.',
    },
    {
      fa: 'به دیوار تکیه می‌دهی و چشم می‌بندی. سه صدا را از هم جدا می‌کنی: خش‌خش آجر، نفس خودت، و یک نفس دیگر که با نفس تو هم‌زمان نیست.',
      en: 'You lean on the concrete and close your eyes. Three sounds separate: grit shifting, your own breath, and another breath that does not keep your time.',
    },
  ],
  move: [
    {
      fa: 'راه می‌افتی. آسفالت زیر پوتین‌هایت نرم است، مثل چیزی که زیرش خالی باشد. دو کوچه که رد می‌کنی، سایه‌ای هست که با تو راه نمی‌آید ولی می‌ایستد وقتی می‌ایستی.',
      en: 'You move. The asphalt is soft under your boots, like something hollow beneath it. Two alleys on, there is a shadow that does not walk with you but stops when you stop.',
    },
    {
      fa: 'از میان آوارها می‌گذری. جایی مجبور می‌شوی سینه‌خیز بروی؛ زیر بدنت چیزی می‌شکند و بوی الکل کهنه بلند می‌شود. وقتی بلند می‌شوی، دستت می‌لرزد.',
      en: 'You cross the rubble. At one point you have to crawl; something cracks under your chest and the smell of old alcohol rises. When you stand, your hands are shaking.',
    },
  ],
  say: [
    {
      fa: 'حرف را که می‌زنی، مکث می‌کند؛ مکثی که یک نفس بلندتر از حد معمول است. بعد شانه بالا می‌اندازد: «همان‌جا بودم که گفتم.» ولی چشمش به دست‌هایش است، نه به تو.',
      en: 'When you say it, the pause is one breath longer than it should be. Then a shrug: "I was where I said I was." But the eyes go to their hands, not to you.',
    },
    {
      fa: 'جواب نمی‌دهی؛ فقط نگاه می‌کنی. آن‌قدر نگاه می‌کنی که سرش را برمی‌گرداند و به دیوار می‌گوید: «بعداً.» و «بعداً» در این شهر یعنی هیچ‌وقت.',
      en: 'You do not answer, only look. You look long enough that they turn their head and say to the wall: "Later." In this city, later means never.',
    },
  ],
  use: [
    {
      fa: 'درش را باز می‌کنی. آنچه انتظار داشتی نیست: بوی فلز و کهنگی، و حس اینکه چیزی از دستت کم شد که دیگر برنمی‌گردد.',
      en: 'You open it. It is not what you expected: metal and staleness, and the sense that something left your hands that will not come back.',
    },
    {
      fa: 'استفاده‌اش می‌کنی و نتیجه‌اش را روی پوستت حس می‌کنی؛ سوزش، بعد بی‌حسی. بهتر شد، ولی به قیمتی که هنوز نمی‌دانی چقدر است.',
      en: 'You use it and feel the result on your skin: a burn, then numbness. Better — at a price you cannot yet read.',
    },
  ],
  do: [
    {
      fa: 'دستت را دراز می‌کنی و کار را انجام می‌دهی. ساده‌تر از آن بود که فکر می‌کردی، و همین نگران‌کننده است. چیزی که ساده باشد، معمولاً قبلاً انتخاب شده است.',
      en: 'You reach out and do it. It is easier than you expected, which is the worrying part. Anything this easy has usually been chosen for you already.',
    },
    {
      fa: 'پارچه را کنار می‌زنی. زخم تمیز نیست. لبش قرمز است و بویش آن بوی همیشگی نیست. باید تصمیم بگیری چند قطره از شیشهٔ بتادین را خرج کنی.',
      en: 'You lift the cloth. The cut is not clean. Its edge is red and the smell is not the usual one. You have to decide how many drops of iodine to spend.',
    },
  ],
}

function hash(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return Math.abs(value)
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length] as T
}

const CONTEXT_CARDS: ActionCard[] = [
    {
      id: 'of-east-reservoir',
      kind: 'move',
      title: { fa: 'راه بیفت سمت مخزن', en: 'Head for the reservoir' },
      description: {
        fa: 'اگر تا ظهر آب نبری، انبار سهمیه‌ات را قطع می‌کند.',
        en: 'No water by noon and the depot cuts your ration.',
      },
      prompt: {
        fa: 'به سمت مخزن شرقی راه می‌افتم.',
        en: 'I set off toward the east reservoir.',
      },
      cost: { fa: '۴۰ دقیقه', en: '40 min' },
    },
    {
      id: 'press-mira',
      kind: 'say',
      title: { fa: 'فشار بیاور روی میرا', en: 'Press Mira' },
      description: {
        fa: 'یک بار دیگر بپرس؛ این بار با اسم چاه هفتم.',
        en: 'Ask again — this time with the name of well seven.',
      },
      prompt: {
        fa: 'می‌گویم: «چاه هفتم چه ربطی به دیشب داشت؟»',
        en: 'I say: "What did well seven have to do with last night?"',
      },
    },
    {
      id: 'take-the-bus',
      kind: 'observe',
      title: { fa: 'برو سراغ اتوبوس', en: 'Go to the bus' },
      description: {
        fa: 'صدای موتورش سه بار در شب بلند می‌شود. امشب می‌شود بار سوم.',
        en: 'Its engine rises three times a night. Tonight is the third.',
      },
      prompt: {
        fa: 'به سمت اتوبوس در انتهای سالن می‌روم.',
        en: 'I walk toward the bus at the far end of the hall.',
      },
    },
    {
      id: 'bandage',
      kind: 'do',
      title: { fa: 'زخم را ببند', en: 'Dress the wound' },
      description: {
        fa: 'با پارچهٔ تمیزتر؛ بتادین را نگه دار برای بعد.',
        en: 'With the cleaner cloth. Save the iodine for later.',
      },
      prompt: {
        fa: 'زخم مچم را با پارچهٔ تمیزتر می‌بندم.',
        en: 'I bind the cut on my wrist with the cleaner cloth.',
      },
    },
    {
      id: 'wait',
      kind: 'observe',
      title: { fa: 'صبر کن تا روشن شود', en: 'Wait for light' },
      description: {
        fa: 'در تاریکی ماندن گاهی عاقلانه‌ترین کار است؛ گاهی هم تنها کاری که می‌شود کرد.',
        en: 'Staying in the dark is sometimes the wisest move. Sometimes the only one.',
      },
      prompt: {
        fa: 'می‌نشینم و منتظر می‌مانم تا هوا روشن شود.',
        en: 'I sit and wait for the light.',
      },
      cost: { fa: 'یک ساعت', en: '1h' },
    },
]

export interface OfflineOptions {
  state: GameState
  input: string
  card?: ActionCard
  channel?: Channel
}

/** Deterministic narration + delta for the current turn. */
export function offlineTurn({
  state,
  input,
  card,
  channel = 'scene',
}: OfflineOptions): NarratorReply {
  const seed = hash(`${state.seed}:${state.turn}:${input}`)

  if (channel === 'mind') {
    // Insight without a cost is cheating: the mind, or the body, pays.
    const anchor =
      state.characters.find((character) => character.presence === 'present')?.id ??
      state.missions.find((mission) => mission.status === 'active' || mission.status === 'open')?.id
    const insight = makeFact({
      id: `insight-${seed % 997}`,
      text: {
        fa: 'دریافتی که هر سه نشانهٔ این شب به یک نفر وصل می‌شوند — و آن یک نفر میرا نیست.',
        en: 'You worked out that all three signs from that night lead to one person — and that person is not Mira.',
      },
      kind: 'insight',
      salience: 55,
      ...(anchor ? { links: [anchor] } : {}),
    })
    return {
      narration: pick(MIND_LINES, seed)[state.lang],
      delta: { vitals: { mind: -1 }, facts: [insight] },
    }
  }
  const kind = card?.kind ?? 'observe'
  const line = pick(LINES[kind] ?? LINES.observe, seed)
  const place = kind === 'move' ? PLACES.alley : state.scene.place
  const threats: Array<0 | 1 | 2 | 3> = [1, 2, 2, 3]
  const threat = threats[seed % threats.length] as 0 | 1 | 2 | 3

  const delta: NonNullable<NarratorReply['delta']> = {
    scene: {
      time: bumpClock(state.scene.time, kind === 'move' ? 35 : 12),
      threat,
      ...(kind === 'move' ? { place } : {}),
    },
    vitals: {
      stamina: kind === 'move' ? -6 : -2,
      thirst: kind === 'move' ? 4 : 2,
      hunger: 1,
      ...(kind === 'do' ? { health: -2 } : {}),
      ...(kind === 'say' ? { mind: -1 } : {}),
    },
    cards: rotateCards(CONTEXT_CARDS, seed + state.turn),
  }

  if (seed % 3 === 0) {
    const found: Item = {
      id: `scrap-${seed % 97}`,
      name: { fa: 'تسمهٔ لاستیکی', en: 'Rubber strap' },
      qty: 1,
      category: 'misc',
      condition: 60,
      note: {
        fa: 'از میان آوار بیرون کشیدی؛ به کار می‌آید، نمی‌دانی کجا.',
        en: 'Pulled it out of the rubble. It will be useful somewhere.',
      },
    }
    delta.addItems = [found]
  }

  if (seed % 4 === 1) {
    delta.relations = [{ id: 'mira', stance: -4, trust: -6 }]
  }

  if (seed % 5 === 2) {
    delta.missions = [{ id: 'water-first', urgency: 3, status: 'active' }]
  }

  if (seed % 7 === 3) {
    // A clue the player earned, wired into the graph so it cannot be lost.
    const anchor =
      state.characters.find((character) => character.presence === 'present')?.id ??
      state.missions[0]?.id
    delta.facts = [
      makeFact({
        id: `clue-${seed % 991}`,
        text: {
          fa: 'روی آسفالت، جای کشیدن چیزی سنگین است؛ به سمت مخزن شرقی می‌رود، نه از آن.',
          en: 'Drag marks in the asphalt: something heavy went toward the east reservoir, not away from it.',
        },
        kind: 'clue',
        salience: 68,
        ...(anchor ? { links: [anchor] } : []),
      }),
    ]
  }

  return { narration: line[state.lang], delta }
}

function rotateCards(cards: ActionCard[], seed: number): ActionCard[] {
  const offset = seed % cards.length
  return [...cards.slice(offset), ...cards.slice(0, offset)].slice(0, 4)
}

export function bumpClock(time: string, minutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  const base = match ? Number(match[1]) * 60 + Number(match[2]) : 0
  const total = (base + minutes) % (24 * 60)
  const hours = Math.floor(total / 60)
  const mins = total % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}
