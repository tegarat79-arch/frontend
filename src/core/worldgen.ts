/**
 * The city, generated.
 *
 * Everything a session starts with used to be authored in one file: the same
 * companion, the same foreman, the same ration clerk, the same rifle in the bag,
 * the same three threads. That is a demo, not a world — and it meant two players
 * who opened two sessions met the same people on the same street with the same
 * rifle in their hands.
 *
 * What is fixed here is *structure*: a city under pressure has a water source
 * somebody controls, a ration book somebody keeps, a companion who is hiding
 * something, and a piece of transport that keeps trying to start. What is drawn
 * per seed is every name, every place, every item in the bag and every detail of
 * those four situations. The narrator never sees a hard-coded person; it sees
 * this session's people, with this session's names.
 */

import { fnv1a } from './hash.ts'
import { NAME_POOL } from './names.ts'
import { openingById, pickOpening, type Opening } from './openings.ts'
import { STARTING_SKILLS } from './skills.ts'
import { composeCards } from './cards.ts'
import type {
  Character,
  Condition,
  Fact,
  GameState,
  GraphEdge,
  Item,
  Loc,
  Mission,
  Relation,
} from './types.ts'

export const SCENARIO_ID = 'ashfall'
export const SCENARIO_TITLE: Loc = { fa: 'خاکستر', en: 'Ashfall' }

const loc = (fa: string, en: string): Loc => ({ fa, en })

/** Deterministic pick: the same seed always builds the same city. */
function pick<T>(list: readonly T[], seed: number, salt: string): T {
  return list[fnv1a(`${seed}:${salt}`) % list.length]!
}

function pickMany<T>(list: readonly T[], seed: number, salt: string, count: number): T[] {
  const out: T[] = []
  const used = new Set<number>()
  for (let index = 0; out.length < count && index < list.length * 3; index += 1) {
    const at = fnv1a(`${seed}:${salt}:${index}`) % list.length
    if (used.has(at)) continue
    used.add(at)
    out.push(list[at]!)
  }
  return out
}

function shuffled<T>(list: readonly T[], seed: number, salt: string): T[] {
  return pickMany(list, seed, salt, list.length)
}

/** A person: a first name and a surname that belongs to the same street. */
function person(seed: number, salt: string, gender: 'feminine' | 'masculine', title?: string): Loc {
  const first = pick(NAME_POOL[gender], seed, `${salt}:first`)
  const surname = pick(NAME_POOL.surnames, seed, `${salt}:last`)
  const full = `${first} ${surname}`
  return title ? loc(`${title} ${full}`, `${title} ${full}`) : loc(full, full)
}

/* ------------------------------------------------------------------ pools */

const GATEKEEPER_TITLE = ['سرکارگر', 'سروان', 'سرگرد', 'حاج'] as const
const KEEPER_TITLE = ['خانم', 'حاج‌خانم', 'بی‌بی'] as const

/** What the companion is hiding. Two or three words, so it can be named aloud. */
const SECRET_THINGS: Loc[] = [
  loc('قرارِ دیشب', "last night's meeting"),
  loc('پسرِ خواهرش', 'her sister\'s boy'),
  loc('نامِ خط‌خورده', 'the struck-out name'),
  loc('کلیدِ گم‌شده', 'the missing key'),
  loc('زخمِ پشت گوشش', 'the cut behind her ear'),
  loc('ساعتِ برنزی', 'the brass watch'),
]

const COMPANION_WANTS: Loc[] = [
  loc('بفهمد آن قرار دیشب با چه کسی بود', 'to learn who last night\'s meeting was with'),
  loc('پسر خواهرش را از فهرست کار بیرون بکشد', 'to get her sister\'s boy off the work list'),
  loc('بفهمد چه کسی نامش را از دفتر خط زده', 'to find out who struck the name from the book'),
  loc('کلیدی را پس بگیرد که از دستش افتاده', 'to get back a key that slipped out of her hand'),
  loc('نگذارد کسی زخمِ پشت گوشش را ببیند', 'to keep anyone from seeing the cut behind her ear'),
  loc('ساعت برنزی را به صاحبش برگرداند', 'to return the brass watch to its owner'),
]

const COMPANION_FEARS: Loc[] = [
  loc('اینکه مجبور شود بین تو و آن قرار یکی را انتخاب کند', 'being made to choose between you and that meeting'),
  loc('اینکه اسم پسر خواهرش را بالای فهرست ببیند', 'seeing her sister\'s boy at the top of the list'),
  loc('اینکه بفهمند خودش نامش را خط زده', 'them learning she struck the name herself'),
  loc('اینکه کلید به دست کسی بیفتد که می‌شناسد', 'the key reaching someone she knows'),
  loc('اینکه کسی زخمش را دیده باشد و چیزی نگفته باشد', 'someone having seen the wound and said nothing'),
]

const SPEECH: Record<'companion' | 'gatekeeper' | 'keeper', Loc[]> = {
  companion: [
    loc('کم‌حرف، جواب‌های کوتاه، وقتی دروغ می‌گوید جمله‌اش را با «راستش» شروع می‌کند', 'Sparse. Short answers. When she lies she opens with "honestly"'),
    loc('با دست حرف می‌زند پیش از آنکه با جمله؛ وقتی خسته است اسم کسی را صدا نمی‌زند', 'Talks with her hands before her voice; when tired she uses no names at all'),
    loc('شوخی نمی‌کند ولی کنایه دارد؛ هرچه را نمی‌خواهد بگوید با یک سؤال عوض می‌کند', 'Not funny, but dry; whatever she will not say, she replaces with a question'),
  ],
  gatekeeper: [
    loc('با فاصله حرف می‌زند، قیمت می‌دهد نه جواب، اسم کوچک کسی را صدا نمی‌زند', 'Talks at a distance. Quotes prices, not answers. Never uses a first name'),
    loc('آرام و اداری؛ هر جمله‌اش یک بند از یک آیین‌نامهٔ حفظی است', 'Quiet and clerical; every sentence is a clause he has memorised'),
    loc('بلند حرف می‌زند تا همسایه بشنود، و مهربان است وقتی کسی نگاهش می‌کند', 'Loud enough for the neighbours, and kind whenever somebody is watching'),
  ],
  keeper: [
    loc('جمله‌ها را نصفه می‌گذارد و بقیه را با سکوت می‌گوید؛ عدد را به فارسی می‌گوید، نه با انگشت', 'Leaves sentences half-finished and lets the silence do the rest. Says numbers in words, never on her fingers'),
    loc('خط دفتر را با انگشت دنبال می‌کند و اسم‌ها را طوری می‌خواند که معلوم نشود کدام را دوست دارد', 'Follows the line with a finger and reads the names so nobody can tell which one she loves'),
    loc('با تو مهربان است و با دفتر نه؛ وقتی چیزی را می‌نویسد، دو بار می‌نویسد', 'Kind to you, not to the book; when she writes something, she writes it twice'),
  ],
}

/** The gear catalogue this city can actually supply at the start. */
const STARTER_GEAR: Array<{ model: string; name: Loc; category: Item['category']; qty?: number; wear: number; note?: Loc }> = [
  {
    model: 'rebar',
    name: loc('میلگرد تیز', 'Sharpened rebar'),
    category: 'tool',
    wear: 34,
    note: loc(
      'نوکش خم شده و یک لایه زنگ رویش نشسته؛ ولی این چیز نمی‌شکند.',
      'The tip is bent and a skin of rust has settled on it. The thing itself does not break.',
    ),
  },
  {
    model: 'canteen',
    name: loc('قوطی فلزی آب', 'Steel canteen'),
    category: 'tool',
    wear: 30,
    note: loc('یک سوم پر؛ آبش بوی فلز می‌دهد.', 'A third full. The water tastes of the can.'),
  },
  {
    model: 'iodine',
    name: loc('بتادین', 'Iodine'),
    category: 'med',
    wear: 22,
    note: loc('نصف شیشه؛ برای دو زخم دیگر کافی است.', 'Half a bottle. Two more wounds.'),
  },
  {
    model: 'ration',
    name: loc('بیسکویت فشرده', 'Compressed ration'),
    category: 'food',
    qty: 2,
    wear: 12,
  },
  { model: 'battery', name: loc('باتری قلمی', 'AA battery'), category: 'tool', qty: 3, wear: 0 },
  { model: 'wrench', name: loc('آچار لوله‌گیر', 'Pipe wrench'), category: 'tool', wear: 40 },
  { model: 'lighter', name: loc('فندک بنزینی', 'Petrol lighter'), category: 'tool', wear: 55 },
]

const KEEPSAKES: Array<{ id: string; name: Loc; note: Loc }> = [
  {
    id: 'photo',
    name: loc('عکس تاشده', 'Folded photo'),
    note: loc(
      'دو چهره که یکی از آن‌ها را به‌سختی به یاد می‌آوری.',
      'Two faces. You barely remember one of them.',
    ),
  },
  {
    id: 'letter',
    name: loc('نامهٔ نصفه', 'Half a letter'),
    note: loc('نیمهٔ اول با خطی نوشته شده که خط تو نیست.', 'The first half is in a hand that is not yours.'),
  },
  {
    id: 'ring',
    name: loc('انگشتر بی‌سنگ', 'A ring without its stone'),
    note: loc('سنگش را یادت نمی‌آید کجا افتاد.', 'You cannot remember where the stone went.'),
  },
]

/** Kinds of transport that keep trying to start, and never quite do. */
const ENGINE_THINGS = [
  loc('اتوبوس', 'bus'),
  loc('موتور پمپ', 'pump engine'),
  loc('دیزل‌ژنراتور', 'diesel generator'),
] as const

/* ------------------------------------------------------------------ the world */

export interface GeneratedWorld {
  scene: GameState['scene']
  opening: Opening
  inventory: Item[]
  relations: Relation[]
  characters: Character[]
  facts: Fact[]
  missions: Mission[]
  edges: GraphEdge[]
  conditions: Condition[]
}

export function generateWorld(seed: number): GeneratedWorld {
  const opening = pickOpening(seed)

  // ---- people -----------------------------------------------------------
  const companionName = person(seed, 'companion', pick(['feminine', 'masculine'] as const, seed, 'g'))
  const gateName = person(seed, 'gate', 'masculine', pick(GATEKEEPER_TITLE, seed, 'gt'))
  const keeperName = person(seed, 'keeper', 'feminine', pick(KEEPER_TITLE, seed, 'kt'))

  const secretThing = pick(SECRET_THINGS, seed, 'secret')
  const waterPlace = loc(pick(NAME_POOL.places, seed, 'waterPlace'), pick(NAME_POOL.places, seed, 'waterPlace'))
  const enginePlace = loc(pick(NAME_POOL.places, seed, 'enginePlace'), pick(NAME_POOL.places, seed, 'enginePlace'))
  const marketPlace = loc(pick(NAME_POOL.places, seed, 'market'), pick(NAME_POOL.places, seed, 'market'))
  const engineThing = pick(ENGINE_THINGS, seed, 'engineThing')

  const companionSecret = loc(
    `دیشب از ${opening.place.fa} بیرون رفت و کسی را دید که نباید می‌دید — و آن دیدار به ${secretThing.fa} وصل است`,
    `Left ${opening.place.en} last night and met someone they should not have — and that meeting leads back to ${secretThing.en}`,
  )

  const characters: Character[] = [
    {
      id: 'companion',
      name: companionName,
      role: loc(
        'همراه؛ سال‌ها پیش با هم از حومه بیرون آمدید',
        'Companion; you both came out of the suburbs years ago',
      ),
      speech: pick(SPEECH.companion, seed, 'sp-1'),
      drives: {
        want: pick(COMPANION_WANTS, seed, 'want'),
        fear: pick(COMPANION_FEARS, seed, 'fear'),
        secret: companionSecret,
      },
      agenda: {
        id: 'agenda-companion',
        title: loc(`رسیدن به ته ${secretThing.fa}`, `Getting to the bottom of ${secretThing.en}`),
        progress: 20 + (fnv1a(`${seed}:prog`) % 40),
        onComplete: loc(
          `${companionName.fa} تنهایی راه می‌افتد و تو فقط ردِ پایش را پیدا می‌کنی`,
          `${companionName.en} leaves alone, and all you find is the trail`,
        ),
        targetId: 'secret',
      },
      presence: 'offstage',
      pull: 60,
    },
    {
      id: 'gatekeeper',
      name: gateName,
      role: loc(
        `کلید ${waterPlace.fa} دست اوست`,
        `Holds the key to ${waterPlace.en}`,
      ),
      speech: pick(SPEECH.gatekeeper, seed, 'sp-2'),
      drives: {
        want: loc(
          'سهمیهٔ انبار را بالا ببرد تا اسم خودش از فهرست کار خط نخورد',
          'To raise the depot quota so their own name stays off the work list',
        ),
        fear: loc(
          `اینکه بفهمند بخشی از ${waterPlace.fa} را به ${marketPlace.fa} می‌فروشد`,
          `That they learn part of ${waterPlace.en} is being sold to ${marketPlace.en}`,
        ),
      },
      agenda: {
        id: 'agenda-gate',
        title: loc(`جابه‌جا کردن بشکه‌های ${waterPlace.fa} در سکوت`, `Moving the barrels at ${waterPlace.en} quietly`),
        progress: 10 + (fnv1a(`${seed}:prog2`) % 30),
        onComplete: loc(
          `${gateName.fa} دو بشکه را جابه‌جا می‌کند و مهر سهمیهٔ تو را باطل اعلام می‌کند`,
          `${gateName.en} moves two barrels and declares your ration stamp void`,
        ),
        targetId: 'water',
      },
      presence: 'offstage',
      pull: 20,
    },
    {
      // A third person with her own business: the street needs somebody whose
      // interest is neither water nor the player, or it reads as a stage.
      id: 'keeper',
      name: keeperName,
      role: loc('دفتر سهمیه دست اوست', 'Keeps the ration book'),
      speech: pick(SPEECH.keeper, seed, 'sp-3'),
      drives: {
        want: loc(
          'کسی را که دوست دارد از فهرست کار بیرون بکشد',
          'To get someone she loves off the work list',
        ),
        fear: loc(
          'اینکه بفهمند سال‌ها یک سهمیه را دو نفر خورده‌اند',
          'That they learn one ration has fed two people for years',
        ),
        secret: loc('اسمی در دفتر با دست خودش خط خورده، نه با دست کسی دیگر', 'A name was struck from the book by her own hand, not another'),
      },
      agenda: {
        id: 'agenda-keeper',
        title: loc('جا انداختن یک سهمیهٔ ساختگی', 'Slipping a fabricated ration in'),
        progress: 40 + (fnv1a(`${seed}:prog3`) % 30),
        onComplete: loc(
          'یک خط اضافه در دفتر نوشته می‌شود؛ فردا یک نفر دیگر در صف چیزی ندارد',
          'One extra line goes into the book; tomorrow somebody else in the queue has nothing',
        ),
        targetId: 'water',
      },
      presence: 'offstage',
      proximity: 'near',
      pull: 45,
    },
  ]

  const relations: Relation[] = [
    {
      id: 'companion',
      name: companionName,
      kind: 'person',
      stance: 30,
      trust: 62,
      note: loc('مدیون هم نیستید؛ فقط از یک جاده آمده‌اید.', 'Nobody owes anybody. You came down the same road.'),
    },
    {
      id: 'gatekeeper',
      name: gateName,
      kind: 'person',
      stance: -10,
      trust: 30,
      note: loc('با تو معامله می‌کند، ولی قیمتش را از قبل نوشته است.', 'Will deal with you, but the price is already written down.'),
    },
    {
      id: 'keeper',
      name: keeperName,
      kind: 'person',
      stance: 10,
      trust: 45,
      note: loc('می‌شناسدت، ولی در دفتر با تو مهربان نیست.', 'Knows you; the book does not soften for you.'),
    },
    {
      id: 'depot',
      name: loc('شورای انبار', 'Depot Council'),
      kind: 'faction',
      stance: 25,
      trust: 55,
      note: loc('به تو مدیون‌اند، ولی بدهی را با آذوقه پس می‌دهند نه با مرد.', 'They owe you — and pay debts in rations, never in men.'),
    },
  ]

  // ---- events (the world's business, not the player's to-do list) --------
  const missions: Mission[] = [
    {
      id: 'water',
      kind: 'event',
      title: loc(`آب، پیش از ظهر`, 'Water, before noon'),
      summary: loc(
        `${waterPlace.fa} دیشب سوراخ شد. ${gateName.fa} از سحر دارد از آن می‌فروشد و شورا تا ظهر سهمیه‌ها را می‌بندد — با تو یا بی‌تو.`,
        `${waterPlace.en} was punctured last night. ${gateName.en} has been selling from it since dawn, and the council closes the ration list at noon — with or without you.`,
      ),
      status: 'open',
      urgency: 2,
      place: waterPlace,
      links: ['gatekeeper', 'companion'],
      expires: { day: 1, time: '12:00' },
      stake: loc(
        `تا ظهر یا سهمیه‌ها بسته می‌شود، یا کسی سهم ${gateName.fa} را می‌شکند و کوچه می‌شود دعوا.`,
        `By noon the list closes, or someone breaks ${gateName.en}'s share open and the alley becomes a fight.`,
      ),
    },
    {
      id: 'engine',
      kind: 'event',
      title: loc(`${engineThing.fa}ی که روشن می‌شود`, `The ${engineThing.en} that starts`),
      summary: loc(
        `هر شب، سه بار، چیزی در ${enginePlace.fa} روشن می‌شود و دوباره خاموش.`,
        `Three times a night, something at ${enginePlace.en} turns over and dies again.`,
      ),
      status: 'open',
      urgency: 1,
      place: enginePlace,
      stake: loc(
        `${companionName.fa} می‌گوید صدایش کسانی را جذب می‌کند که نباید بشنوند.`,
        `${companionName.en} says the noise draws the wrong kind of listener.`,
      ),
    },
    {
      id: 'secret',
      kind: 'event',
      title: loc(`چیزی که ${companionName.fa} نمی‌گوید`, `What ${companionName.en} will not say`),
      summary: loc(
        `از دیشب هر وقت اسم ${secretThing.fa} می‌آید، ${companionName.fa} حرفش را عوض می‌کند.`,
        `Since last night, every mention of ${secretThing.en} makes ${companionName.en} change the subject.`,
      ),
      status: 'open',
      urgency: 0,
      stake: loc(
        'یا چیزی برای پنهان‌کردن دارد، یا برای محافظت از تو دروغ می‌گوید.',
        'Either there is something to hide, or the lie is meant to protect you.',
      ),
    },
  ]

  // ---- ledger -----------------------------------------------------------
  const facts: Fact[] = [
    {
      id: 'wrist-cut',
      text: loc(
        'زخم مچت از دیشب است و یادت نمی‌آید چطور برداشتی.',
        'The cut on your wrist is from last night, and you cannot remember taking it.',
      ),
      kind: 'insight',
      status: 'open',
      salience: 80,
      links: ['companion'],
      turn: 0,
    },
    {
      id: 'engine-three-times',
      text: loc(
        `آن ${engineThing.fa} هر شب سه بار روشن می‌شود و بار سوم کسی سوارش می‌شود.`,
        `The ${engineThing.en} catches three times a night, and on the third someone boards it.`,
      ),
      kind: 'clue',
      status: 'open',
      salience: 70,
      links: ['engine', 'companion'],
      turn: 0,
    },
    {
      id: 'companion-tell',
      text: loc(
        `${companionName.fa} وقتی اسم ${secretThing.fa} می‌آید جمله‌اش را با «راستش» شروع می‌کند.`,
        `Whenever ${secretThing.en} comes up, ${companionName.en} opens with "honestly".`,
      ),
      kind: 'secret',
      status: 'known',
      salience: 90,
      pinned: true,
      links: ['companion', 'secret'],
      turn: 0,
    },
    {
      id: 'gate-side-sale',
      text: loc(
        `${gateName.fa} می‌گوید سهمیه قطع شده، ولی دیشب بشکه‌ای به ${marketPlace.fa} رفت.`,
        `${gateName.en} says the quota is cut, yet a barrel went to ${marketPlace.en} last night.`,
      ),
      kind: 'clue',
      status: 'open',
      salience: 65,
      links: ['gatekeeper', 'water'],
      turn: 0,
    },
  ]

  const edges: GraphEdge[] = [
    { from: 'companion', to: 'water', kind: 'involves' },
    { from: 'companion', to: 'secret', kind: 'involves' },
    { from: 'gatekeeper', to: 'water', kind: 'opposes' },
    { from: 'engine', to: 'companion', kind: 'hints' },
    { from: 'wrist-cut', to: 'companion', kind: 'hints' },
    { from: 'gate-side-sale', to: 'water', kind: 'hints' },
    { from: 'keeper', to: 'water', kind: 'involves' },
  ]

  const conditions: Condition[] = [
    {
      id: 'dehydrated',
      title: loc('کم‌آب', 'Dehydrated'),
      note: loc(
        'زبانت به سقف دهانت چسبیده؛ تا یک ساعت دیگر باید آب پیدا کنی.',
        'Your tongue is stuck to the roof of your mouth. An hour, maybe less.',
      ),
      severity: 'warn',
      turns: 6,
    },
    {
      id: 'left-wrist',
      title: loc('مچ زخمی', 'Cut wrist'),
      note: loc(
        'بند بندِ دستت با پارچه‌ای بسته شده؛ خون بند آمده ولی جای زخم می‌سوزد.',
        'Rag-wrapped and no longer bleeding, but the cut burns under the cloth.',
      ),
      severity: 'info',
    },
  ]

  if (opening.condition === 'wet') {
    conditions.push({
      id: 'wet-through',
      title: loc('خیسِ تا کمر', 'Soaked to the waist'),
      note: loc(
        'شلوارت از آب سنگین است و باد که بخورد، سردت می‌شود.',
        'Your trousers are heavy with water; any wind will find you.',
      ),
      severity: 'info',
      turns: 5,
    })
  }

  if (opening.condition === 'cold') {
    conditions.push({
      id: 'cold-hands',
      title: loc('دستِ سرد', 'Cold hands'),
      note: loc(
        'انگشت‌هایت آن‌قدر سردند که دکمه و ماشه را با تأخیر پیدا می‌کنی.',
        'Your fingers are cold enough that buttons and triggers arrive late.',
      ),
      severity: 'info',
      turns: 4,
    })
  }

  // ---- the bag ----------------------------------------------------------
  // Four things, drawn for this seed: never a fixed kit, and never a rifle you
  // did not find. The keepsake is the fourth, and it is what the story pulls on.
  const gear = pickMany(STARTER_GEAR, seed, 'gear', 3)
  const keepsake = pick(KEEPSAKES, seed, 'keepsake')
  const inventory: Item[] = [
    ...gear.map((entry, index) => ({
      id: `gear-${index + 1}`,
      name: entry.name,
      qty: entry.qty ?? 1,
      category: entry.category,
      model: entry.model,
      wear: entry.wear,
      // Never looked at. The player carries things whose real state they do not
      // know — which is the point of the whole gear system.
      ...(index === 0
        ? { note: loc('از دیشب دستت نگرفته‌ای؛ هرچه هست، هنوز نمی‌دانی.', 'You have not had it in your hands since last night. Whatever it is now, you do not know yet.') }
        : { seen: { wear: entry.wear, day: 1, time: '03:10' } }),
      ...(entry.note && index !== 0 ? { note: entry.note } : {}),
    })),
    { id: keepsake.id, name: keepsake.name, qty: 1, category: 'misc', note: keepsake.note },
  ]

  // ---- who is standing there, and which clock is already running --------
  const present = new Set(opening.present)
  const cast = characters.map((entry) =>
    present.has(entry.id as 'companion' | 'gatekeeper' | 'keeper')
      ? { ...entry, presence: 'present' as const, proximity: 'here' as const, pull: 70 }
      : { ...entry, presence: 'offstage' as const },
  )

  const threaded = missions.map((entry) =>
    entry.id === opening.urgent
      ? { ...entry, status: 'active' as const, urgency: 3 as const }
      : { ...entry, urgency: Math.min(entry.urgency, 2) as 0 | 1 | 2 },
  )

  return {
    opening,
    scene: {
      day: 1,
      time: opening.time,
      place: opening.place,
      weather: opening.weather,
      threat: opening.threat as GameState['scene']['threat'],
    },
    inventory,
    relations,
    characters: cast,
    facts,
    missions: threaded,
    edges,
    conditions,
  }
}

/** The names the opening brief may refer to, filled from this session. */
export function briefSlots(world: {
  characters: Character[]
  missions: Mission[]
}): Record<string, string> {
  const nameOf = (id: string) => world.characters.find((entry) => entry.id === id)?.name.fa ?? ''
  const water = world.missions.find((entry) => entry.id === 'water')
  return {
    companion: nameOf('companion'),
    gatekeeper: nameOf('gatekeeper'),
    keeper: nameOf('keeper'),
    secret: '',
    water: water?.place?.fa ?? '',
    waterEn: water?.place?.en ?? '',
  }
}

/**
 * A run as a player gets it: the city is drawn from the seed, the opening is one
 * of five entry points, and the prose is the narrator's.
 */
export function generateState(lang: 'fa' | 'en', seed: number): GameState {
  const world = generateWorld(seed)
  const base: GameState = {
    version: 1,
    lang,
    seed,
    turn: 0,
    opening: world.opening.id,
    scene: world.scene,
    player: {
      name: { fa: 'تو', en: 'You' },
      vitals: { health: 74, mind: 58, stamina: 41, hunger: 62, thirst: 81 },
      conditions: world.conditions,
      skills: STARTING_SKILLS,
    },
    inventory: world.inventory,
    relations: world.relations,
    characters: world.characters,
    facts: world.facts,
    missions: world.missions,
    edges: world.edges,
    cards: [],
    decisions: [],
    dossier: [],
    chronicle: [],
    world: {
      attention: 0,
      ripples: [],
      beats: [],
      places: [
        {
          id: 'place-here',
          name: world.scene.place,
          note: {
            fa: `${world.scene.weather?.fa ?? ''} — جایی که چشم باز کردی.`,
            en: `${world.scene.weather?.en ?? ''} — where you opened your eyes.`,
          },
          day: 1,
          time: world.scene.time,
        },
        ...pickMany(NAME_POOL.places, seed, 'knownPlaces', 2).map((name, index) => ({
          id: `place-known-${index + 1}`,
          name: loc(name, name),
          note: loc('جایی که نامش را شنیده‌ای، نه خودش را دیده‌ای.', 'Named to you, never seen.'),
          day: 1,
          time: world.scene.time,
        })),
      ],
    },
    log: [],
  }

  // Every session owns its data: a shared reference from a pool would leak one
  // run into the next the first time a system patched it in place.
  const owned = structuredClone(base)
  // Three cards, like every other row: the compiler ranks five candidates, the
  // row above the composer shows the top three.
  return { ...owned, cards: composeCards(owned).slice(0, 3) }
}

export { openingById, shuffled }
