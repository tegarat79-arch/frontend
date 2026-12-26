/**
 * The offline narrator.
 *
 * Two jobs: it keeps the game playable when no model is reachable (sandboxes,
 * offline machines, a missing key), and it is the fixture the turn pipeline is
 * tested against, because it is deterministic for a given seed.
 */

import { makeDecision } from './decisions.ts'
import { makeFact } from './memory.ts'
import { analyseRhythm } from './rhythm.ts'
import type { Beat } from './rhythm.ts'
import type { Attempt } from './resolve.ts'
import type { ActionCard, Channel, DecisionKind, GameState, Item, Loc, NarratorReply } from './types.ts'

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

/**
 * Offline events are chosen by the beat the director asked for, never drawn at
 * random. The prose is a fixture, but *which* fixture appears is a property of
 * the story's state.
 */
const BEAT_EVENTS: Record<Beat, ReadonlyArray<Line>> = {
  complication: [
    {
      fa: 'جلوی درِ خروجی، یک تیر فلزی تازه جوش خورده است. دیشب نبود. کسی تصمیم گرفته تو بمانی.',
      en: 'A fresh weld bars the fire exit. It was not there last night. Someone has decided you stay.',
    },
    {
      fa: 'باتری چراغ‌قوه‌ات همین حالا خالی شد، نه در شب. حساب کن چه چیزی را روشن نگه داشته بودی.',
      en: 'Your torch battery dies now, not overnight. Count what you had been keeping lit.',
    },
  ],
  revelation: [
    {
      fa: 'روی دیوار، با زغال، شماره‌ای نوشته شده که شمارهٔ خودت است. زیرش: «دو نفر دیگر هم می‌دانند.»',
      en: 'On the wall, in charcoal, your own number. Under it: "two others know too."',
    },
    {
      fa: 'می‌فهمی آن سه تق‌تق از لولهٔ آب می‌آید، نه از در. یعنی کسی درون دیوار حرکت می‌کند، نه پشتش.',
      en: 'The three taps come from the water pipe, not the door. Someone moves inside the wall, not behind it.',
    },
  ],
  escalation: [
    {
      fa: 'صدای موتور می‌آید و این بار نمی‌ایستد. نور چراغ‌هایش از شکاف سقف می‌گذرد و روی صورتت می‌ماند.',
      en: 'An engine, and this time it does not stop. Its lights cross the roof break and settle on your face.',
    },
    {
      fa: 'کریم قیمتش را عوض کرده: حالا آب می‌خواهد، نه پول. و می‌داند که تو هیچ نداری.',
      en: 'Karim has changed his price: water now, not money. And he knows you have none.',
    },
  ],
  breather: [
    {
      fa: 'چند دقیقه هیچ اتفاقی نمی‌افتد. میرا کنارت می‌نشیند و بی‌آنکه نگاهت کند، نصف قرص نان را می‌دهد.',
      en: 'For a few minutes nothing happens. Mira sits beside you and, without looking up, hands you half a loaf.',
    },
    {
      fa: 'باد می‌ایستد. برای اولین بار در این هفته، سکوت آن‌قدر کامل است که می‌توانی فکر کنی.',
      en: 'The wind drops. For the first time this week the silence is complete enough to think in.',
    },
  ],
  closure: [
    {
      fa: 'یکی از نگرانی‌هایت دیگر معنا ندارد؛ چیزی که دنبالش بودی خودش آمد و جواب داد، و تو هنوز نایستاده‌ای.',
      en: 'One worry is dead: what you were chasing answered itself, and you have not stopped moving.',
    },
    {
      fa: 'دو تا از تصمیم‌هایت به هم می‌رسند: هر دو یک راه دارند. انتخاب، انتخاب نیست؛ پذیرفتن است.',
      en: 'Two of your choices meet: they share one road. Choosing is no longer choosing, only agreeing.',
    },
  ],
  turn: [
    {
      fa: 'میرا اسم واقعی‌ات را می‌گوید — اسمی که فقط یک نفر در این شهر می‌دانست.',
      en: 'Mira says your real name — a name only one person in this city knew.',
    },
    {
      fa: 'کریم می‌گوید سهمیه‌ات بخشیده شد. بعد اضافه می‌کند: «به یک شرط»، و شرط را نمی‌گوید.',
      en: 'Karim says your ration is forgiven. Then adds "on one condition", and does not name it.',
    },
  ],
}

/**
 * The fixture for a failed attempt. Not excuses — each one names the specific
 * thing that stopped the hand, because that is what the system prompt asks of the
 * model and the fallback is held to the same standard.
 */
const FAIL_LINES: Record<'observe' | 'move' | 'say' | 'use' | 'do', ReadonlyArray<Line>> = {
  observe: [
    {
      fa: 'خیره می‌شوی و چیزی که دنبالش بودی نیست — فقط لکه‌های همان چیزی که قبلاً دیدی. چشم، وقتی خسته باشد، جزئیات را از خودش می‌سازد.',
      en: 'You stare and the thing you were looking for is not there — only the same stains you already read. A tired eye invents its own detail.',
    },
  ],
  move: [
    {
      fa: 'راه می‌افتی و کوچه بن‌بست است: دیوار تازه‌کاری‌شده، بدون دری. برمی‌گردی و می‌فهمی بیست دقیقه از دست رفته — و رد پاهایت را کسی دیده.',
      en: 'You walk and the alley is closed: freshly mortared wall, no door. You turn back knowing twenty minutes are gone — and someone saw your tracks.',
    },
  ],
  say: [
    {
      fa: 'حرف را که می‌زنی، جواب نمی‌گیری. فقط نگاهت می‌کند، طولانی‌تر از آنکه راحت باشد، و بعد از کنارت رد می‌شود. حالا می‌داند که تو می‌خواهی بدانی.',
      en: 'You say it and get nothing back. They just look, longer than is comfortable, then walk past. Now they know that you want to know.',
    },
  ],
  use: [
    {
      fa: 'دستت به چیزی می‌خورد که همراهت نیست. جای خالی‌اش را روی کمربند حس می‌کنی و برای اولین بار مطمئن می‌شوی که دیشب بیشتر از یک چیز از دست داده‌ای.',
      en: 'Your hand closes on something that is not on you. You feel the empty place on the belt, and for the first time you are sure last night took more than one thing.',
    },
  ],
  do: [
    {
      fa: 'دستت را دراز می‌کنی و مانع، مانع است: فلز خم نمی‌شود و شانه‌ات جواب نمی‌دهد. یک لایه از پوست کنده می‌شود و چیزی جز درد به دست نمی‌آوری.',
      en: 'You reach in and the obstacle holds: the metal does not bend and your shoulder is not the tool. A layer of skin comes off, and you buy nothing but pain.',
    },
    {
      fa: 'کار را انجام می‌دهی و آنچه می‌خواستی نمی‌شود؛ چیزی که ساده به نظر می‌رسید، از آن طرف هم طراحی شده بود.',
      en: 'You do it and it does not do what you needed; the simple thing was designed from the other side too.',
    },
  ],
}

/** Acts the player states outright, so the offline ledger is never fiction. */
const INTENTS: ReadonlyArray<{ kind: DecisionKind; re: RegExp; text: Loc }> = [
  {
    kind: 'threatened',
    re: /تهدید|وگرنه|می‌کشمت|threat|or else|i(?:'|’| a)?ll kill/i,
    text: { fa: 'تهدیدشان کردی', en: 'you threatened them' },
  },
  {
    kind: 'lied',
    re: /دروغ|بهشان دروغ|lie to|bluff/i,
    text: { fa: 'به آن‌ها دروغ گفتی', en: 'you lied to them' },
  },
  {
    kind: 'helped',
    re: /کمک|نجات|help|save you|پناه/i,
    text: { fa: 'کمکشان کردی', en: 'you helped them' },
  },
]

function intentDecision(state: GameState, input: string): NarratorReply['delta'] {
  const intent = INTENTS.find((entry) => entry.re.test(input))
  if (!intent) return undefined
  const target =
    state.characters.find((character) => character.presence === 'present') ??
    state.characters.find((character) => character.presence !== 'gone')
  if (!target) return undefined
  return {
    decisions: [
      makeDecision({
        characterId: target.id,
        kind: intent.kind,
        weight: 2,
        text: intent.text,
        turn: state.turn,
      }),
    ],
  }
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

interface OfflineOptions {
  state: GameState
  input: string
  card?: ActionCard
  channel?: Channel
  /** The engine's adjudication, when the turn went through a check. */
  attempt?: Attempt
}

/** Deterministic narration + delta for the current turn. */
export function offlineTurn({
  state,
  input,
  card,
  channel = 'scene',
  attempt,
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

  // The director, not the seed, decides what kind of turn this is.
  const rhythm = analyseRhythm(state)
  const beatLine = pick(BEAT_EVENTS[rhythm.beat], seed)
  const threatStep = rhythm.beat === 'escalation' || rhythm.beat === 'turn' ? 1 : rhythm.beat === 'breather' ? -1 : 0
  const threat = Math.max(0, Math.min(3, state.scene.threat + threatStep)) as 0 | 1 | 2 | 3
  const intent = intentDecision(state, input)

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
    // No cards here on purpose: the turn compiles the row from the state it
    // produced, so the deck can never drift from the world.
    ...(intent ?? {}),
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

  // A verdict is not decoration: when the attempt failed, the fixture says so.
  if (attempt && attempt.outcome === 'failure') {
    const failed = pick(FAIL_LINES[kind] ?? FAIL_LINES.do, seed)
    return {
      narration: `${failed[state.lang]}\n\n${beatLine[state.lang]}`,
      delta: {
        scene: {
          time: bumpClock(state.scene.time, attempt.cost.minutes),
          ...(attempt.cost.threat
            ? { threat: Math.max(0, Math.min(3, state.scene.threat + attempt.cost.threat)) as 0 | 1 | 2 | 3 }
            : {}),
          ...(kind === 'move' ? { place } : {}),
        },
        ...(intent ?? {}),
      },
    }
  }

  const partial =
    attempt?.outcome === 'partial'
      ? state.lang === 'fa'
        ? '\n\nنصفش شد. آن نصف دیگرش را همین حالا از تو گرفت.'
        : '\n\nHalf of it lands. It takes the other half out of you now.'
      : ''

  return { narration: `${line[state.lang]}${partial}\n\n${beatLine[state.lang]}`, delta }
}

export function bumpClock(time: string, minutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  const base = match ? Number(match[1]) * 60 + Number(match[2]) : 0
  const total = (base + minutes) % (24 * 60)
  const hours = Math.floor(total / 60)
  const mins = total % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}
