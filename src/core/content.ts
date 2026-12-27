/**
 * The starting situation of the default scenario: "خاکستر / Ashfall".
 *
 * Content is authored per-language so the narrator never has to translate the
 * seed world; the model only continues it. Kept in one file on purpose — the
 * whole opening is editorial work, not engine logic.
 */

import { composeCards } from './cards.ts'
import { openingById, pickOpening, type Opening, type OpeningId } from './openings.ts'
import { STARTING_SKILLS } from './skills.ts'
import type {
  GraphEdge,
  Character,
  Condition,
  Fact,
  GameState,
  Item,
  Loc,
  Mission,
  Relation,
} from './types.ts'

export const SCENARIO_ID = 'ashfall'
export const SCENARIO_TITLE: Loc = { fa: 'خاکستر', en: 'Ashfall' }

/**
 * Seed gear carries a hidden `wear` figure and, where it matters, a catalogue
 * `model`. Whether the player *knows* the state is separate: the G3 below has
 * never been looked at, which is exactly what makes the first inspection a
 * scene instead of a status readout.
 */
const item = (
  id: string,
  name: Loc,
  qty: number,
  category: Item['category'],
  extra: Omit<Partial<Item>, 'id' | 'name' | 'qty' | 'category'> = {},
): Item => ({ id, name, qty, category, ...extra })

const relation = (
  id: string,
  name: Loc,
  kind: Relation['kind'],
  stance: number,
  trust: number,
  note: Loc,
): Relation => ({ id, name, kind, stance, trust, note })

const mission = (m: Mission): Mission => m

const character = (c: Character): Character => c

const fact = (f: Fact): Fact => f

export function seedState(
  lang: 'fa' | 'en',
  seed = Date.now() % 100000,
  /**
   * Which opening to build.
   *
   * Omitted means the canonical one: `seedState` is used all over the test suite
   * and by tools that want a known world. A *player* never calls it directly —
   * `freshState` draws an opening from the seed, which is what makes two runs
   * start in different places.
   */
  openingId?: OpeningId | 'ashfall',
): GameState {
  // 'ashfall' is the name the canonical opening has always had; keep it working.
  const opening: Opening = openingById(openingId === 'ashfall' ? 'terminal' : (openingId as OpeningId | undefined))
  const conditions: Condition[] = [
    {
      id: 'dehydrated',
      title: { fa: 'کمآب', en: 'Dehydrated' },
      note: {
        fa: 'زبانت به سقف دهانت چسبیده؛ تا یک ساعت دیگر باید آب پیدا کنی.',
        en: 'Your tongue is stuck to the roof of your mouth. An hour, maybe less.',
      },
      severity: 'warn',
      turns: 6,
    },
    {
      id: 'left-wrist',
      title: { fa: 'مچ زخمی', en: 'Cut wrist' },
      note: {
        fa: 'بند بندِ دستت با پارچهای بسته شده؛ خون بند آمده ولی جای زخم میسوزد.',
        en: 'Rag-wrapped and no longer bleeding, but the cut burns under the cloth.',
      },
      severity: 'info',
    },
  ]

  const inventory: Item[] = [
    item('g3', { fa: 'تفنگ ژ۳', en: 'G3 rifle' }, 1, 'weapon', {
      model: 'g3',
      // A night in damp ash on a rifle nobody has cleaned: worn, not broken.
      wear: 46,
      // Never checked. The player carries a rifle whose real state they do not
      // know — which is the point of the whole gear system.
      note: {
        fa: 'خشابش پر است و از دیشب دستت نگرفته‌ای؛ هرچه هست، هنوز نمی‌دانی.',
        en: 'The magazine is full and you have not had your hands on it since last night. Whatever it is now, you do not know yet.',
      },
    }),
    item('pry-bar', { fa: 'میلگرد تیز', en: 'Sharpened rebar' }, 1, 'weapon', {
      model: 'rebar',
      wear: 34,
      seen: { wear: 34, day: 1, time: '03:10' },
      note: {
        fa: 'نوکش خم شده و یک لایه زنگ رویش نشسته؛ ولی این چیز نمی‌شکند.',
        en: 'The tip is bent and a skin of rust has settled on it. The thing itself does not break.',
      },
    }),
    item('canteen', { fa: 'قوطی فلزی آب', en: 'Steel canteen' }, 1, 'tool', {
      model: 'canteen',
      wear: 30,
      seen: { wear: 30, day: 1, time: '03:10' },
      note: {
        fa: 'یک سوم پر؛ آبش بوی فلز می‌دهد.',
        en: 'A third full. The water tastes of the can.',
      },
    }),
    item('iodine', { fa: 'بتادین', en: 'Iodine' }, 1, 'med', {
      model: 'iodine',
      wear: 22,
      seen: { wear: 22, day: 1, time: '02:40' },
      note: {
        fa: 'نصف شیشه؛ برای دو زخم دیگر کافی است.',
        en: 'Half a bottle. Two more wounds.',
      },
    }),
    item('ration', { fa: 'بیسکویت فشرده', en: 'Compressed ration' }, 2, 'food', {
      model: 'ration',
      wear: 12,
      seen: { wear: 12, day: 1, time: '02:40' },
    }),
    item('photo', { fa: 'عکس تاشده', en: 'Folded photo' }, 1, 'misc', {
      note: {
        fa: 'دو چهره که یکی از آن‌ها را به‌سختی به یاد می‌آوری.',
        en: 'Two faces. You barely remember one of them.',
      },
    }),
    item('battery', { fa: 'باتری قلمی', en: 'AA battery' }, 3, 'tool', {}),
  ]

  const relations: Relation[] = [
    relation(
      'mira',
      { fa: 'میرا', en: 'Mira' },
      'person',
      55,
      40,
      {
        fa: 'همراه قدیمی؛ هنوز باورت دارد ولی چیزی را از تو پنهان میکند.',
        en: 'An old companion. She still believes you, and hides one thing.',
      },
    ),
    relation(
      'sgt-karim',
      { fa: 'سرکارگر کریم', en: 'Foreman Karim' },
      'person',
      -20,
      10,
      {
        fa: 'سرِ آب با تو مشکل دارد. معامله میکند، نه دوستی.',
        en: 'Has a problem with you over the water. He trades, he does not befriend.',
      },
    ),
    relation(
      'the-quiet',
      { fa: 'خاموشان', en: 'The Quiet' },
      'faction',
      -60,
      0,
      {
        fa: 'کسانی که صدایشان را بردند. اگر ببینندت، صدایی برای اعتراض نمیماند.',
        en: 'Those who had their voices taken. If they see you, no voice is left to object.',
      },
    ),
    relation(
      'depot',
      { fa: 'شورای انبار', en: 'Depot Council' },
      'faction',
      25,
      55,
      {
        fa: 'به تو مدیوناند، ولی بدهی را با آذوقه پس میدهند نه با مرد.',
        en: 'They owe you — and pay debts in rations, never in men.',
      },
    ),
  ]

  const missions: Mission[] = [
    // An event, not a quest. The reservoir is already being fought over by people
    // who do not need the player to turn up: Karim is selling from it, the council
    // is closing the list at noon, and the clock in `expires` runs whether or not
    // anyone in the story lifts a finger.
    mission({
      id: 'water-first',
      kind: 'event',
      title: { fa: 'آب، پیش از ظهر', en: 'Water, before noon' },
      summary: {
        fa: 'مخزن محلهٔ شرقی دیشب سوراخ شد. کریم از سحر دارد از آن می‌فروشد و شورای انبار تا ظهر سهمیه‌ها را می‌بندد — با تو یا بی‌تو.',
        en: 'The east reservoir was punctured last night. Karim has been selling from it since dawn, and the depot council closes the ration list at noon — with or without you.',
      },
      status: 'active',
      urgency: 3,
      place: { fa: 'مخزن شرقی', en: 'East reservoir' },
      links: ['sgt-karim', 'mira'],
      expires: { day: 1, time: '12:00' },
      stake: {
        fa: 'تا ظهر یا سهمیه‌ها بسته می‌شود، یا کسی سهم کریم را می‌شکند و کوچه می‌شود دعوا.',
        en: 'By noon the list closes, or someone breaks Karim\'s share open and the alley becomes a fight.',
      },
    }),
    mission({
      id: 'the-bus',
      kind: 'event',
      title: { fa: 'اتوبوسی که روشن میشود', en: 'The bus that starts' },
      summary: {
        fa: 'هر شب، سه بار، یک اتوبوس در ترمینال متروک روشن میشود و دوباره خاموش.',
        en: 'Three times a night, a bus in the dead terminal turns over and dies again.',
      },
      status: 'open',
      urgency: 1,
      place: { fa: 'ترمینال متروک', en: 'Dead terminal' },
      stake: {
        fa: 'میرا میگوید صدای موتور، شکارچیها را جذب میکند.',
        en: 'Mira says the engine note draws the hunters.',
      },
    }),
    mission({
      id: 'mira-secret',
      kind: 'event',
      title: { fa: 'چیزی که میرا نمیگوید', en: 'What Mira will not say' },
      summary: {
        fa: 'از دیشب هر وقت اسم «چاه هفتم» میآید، میرا حرفش را عوض میکند.',
        en: 'Since last night, every mention of "well seven" makes Mira change the subject.',
      },
      status: 'open',
      urgency: 0,
      stake: { fa: 'یا چیزی برای پنهانکردن دارد، یا برای محافظت از تو دروغ میگوید.', en: 'Either she is hiding something, or lying to protect you.' },
    }),
  ]

  const characters: Character[] = [
    character({
      id: 'mira',
      name: { fa: 'میرا', en: 'Mira' },
      role: { fa: 'همراه؛ سال‌ها پیش با هم از حومه بیرون آمدید', en: 'Companion; you both came out of the suburbs years ago' },
      speech: {
        fa: 'کم‌حرف، جواب‌های کوتاه، وقتی دروغ می‌گوید جمله‌اش را با «راستش» شروع می‌کند',
        en: 'Sparse. Short answers. When she lies she opens with "honestly"',
      },
      drives: {
        want: { fa: 'بفهمد چاه هفتم کجا بسته شده و چه کسی بستش', en: 'To learn where well seven was sealed, and by whom' },
        fear: { fa: 'اینکه مجبور شود بین تو و خواهرش یکی را انتخاب کند', en: 'Being forced to choose between you and her sister' },
        secret: { fa: 'دیشب از ترمینال بیرون رفت و کسی را دید که نباید می‌دید', en: 'She left the terminal last night and met someone she should not have' },
      },
      agenda: {
        id: 'well-seven',
        title: { fa: 'پیدا کردن دهانهٔ چاه هفتم', en: 'Find the mouth of well seven' },
        progress: 34,
        onComplete: {
          fa: 'میرا نقشهٔ نیمه‌سوختهٔ چاه را پیدا می‌کند و تصمیم می‌گیرد تنهایی برود',
          en: 'Mira finds the half-burnt map of the well and decides to go alone',
        },
        targetId: 'mira-secret',
      },
      presence: 'present',
      pull: 70,
    }),
    character({
      id: 'sgt-karim',
      name: { fa: 'سرکارگر کریم', en: 'Foreman Karim' },
      role: { fa: 'سرِ آب شرقی؛ کلید مخزن دست اوست', en: 'Runs the eastern water; the reservoir key is his' },
      speech: {
        fa: 'با فاصله حرف می‌زند، قیمت می‌دهد نه جواب، اسم کوچک کسی را صدا نمی‌زند',
        en: 'Talks at a distance. Quotes prices, not answers. Never uses a first name',
      },
      drives: {
        want: { fa: 'سهمیهٔ انبار را دو برابر کند تا خودش از فهرست خط نخورد', en: 'To double the depot quota so his own name stays off the strike list' },
        fear: { fa: 'اینکه بفهمند یک سوم آب مخزن را به بازار سوخته می‌فروشد', en: 'That they learn he sells a third of the reservoir to the burnt market' },
      },
      agenda: {
        id: 'karim-skims',
        title: { fa: 'جابه‌جا کردن بشکه‌های مخزن در سکوت', en: 'Moving the reservoir barrels quietly' },
        progress: 12,
        onComplete: {
          fa: 'کریم دو بشکه را جابه‌جا می‌کند و مهر سهمیهٔ تو را باطل اعلام می‌کند',
          en: 'Karim moves two barrels and declares your ration stamp void',
        },
        targetId: 'water-first',
      },
      presence: 'offstage',
      pull: 20,
    }),
    // A third person with her own business: the cast needs somebody whose
    // interest is neither water nor the player, or the street reads as a stage.
    character({
      id: 'nesa',
      name: { fa: 'ننه‌نسا', en: 'Naneh Nesa' },
      role: { fa: 'دفتر سهمیه دست اوست؛ بی‌اجازهٔ او هیچ قوطی‌ای جابه‌جا نمی‌شود', en: 'Keeps the ration book; no tin moves without her say' },
      speech: {
        fa: 'جمله‌ها را نصفه می‌گذارد و بقیه را با سکوت می‌گوید؛ عدد را به فارسی می‌گوید، نه با انگشت',
        en: 'Leaves sentences half-finished and lets the silence do the rest. Says numbers in words, never on her fingers',
      },
      drives: {
        want: { fa: 'پسرش را از فهرست کارگران انبار بیرون بکشد', en: 'To get her son off the depot work list' },
        fear: { fa: 'اینکه بفهمند سال‌ها یک سهمیه را دو نفر خورده‌اند', en: 'That they learn one ration has fed two people for years' },
        secret: { fa: 'اسم پسرش در دفتر با دست خودش خط خورده، نه با دست کریم', en: "Her son's name was struck from the book by her own hand, not Karim's" },
      },
      agenda: {
        id: 'nesa-list',
        title: { fa: 'جا انداختن یک سهمیهٔ ساختگی برای پسرش', en: 'Slipping a fabricated ration in for her son' },
        progress: 58,
        onComplete: {
          fa: 'ننه‌نسا یک خط اضافه در دفتر می‌نویسد؛ فردا یک نفر دیگر در صف آب چیزی ندارد',
          en: 'Naneh Nesa writes one extra line in the book; tomorrow somebody else in the water queue has nothing',
        },
        targetId: 'water-first',
      },
      presence: 'offstage',
      proximity: 'near',
      pull: 45,
    }),
  ]

  const facts: Fact[] = [
    fact({
      id: 'wrist-cut',
      text: {
        fa: 'زخم مچت از دیشب است و یادت نمی‌آید چطور برداشتی.',
        en: 'The cut on your wrist is from last night, and you cannot remember taking it.',
      },
      kind: 'insight',
      status: 'open',
      salience: 80,
      links: ['mira'],
      turn: 0,
    }),
    fact({
      id: 'bus-three-times',
      text: {
        fa: 'اتوبوس هر شب سه بار روشن می‌شود و بار سوم کسی سوارش می‌شود.',
        en: 'The bus turns over three times a night, and on the third someone boards it.',
      },
      kind: 'clue',
      status: 'open',
      salience: 70,
      links: ['the-bus', 'mira'],
      turn: 0,
    }),
    fact({
      id: 'mira-well-seven-lie',
      text: {
        fa: 'میرا وقتی اسم چاه هفتم می‌آید جمله‌اش را با «راستش» شروع می‌کند.',
        en: 'Whenever well seven comes up, Mira opens with "honestly".',
      },
      kind: 'secret',
      status: 'known',
      salience: 90,
      pinned: true,
      links: ['mira', 'mira-secret'],
      turn: 0,
    }),
    fact({
      id: 'karim-quota',
      text: {
        fa: 'کریم می‌گوید سهمیه قطع شده، ولی دیشب سه بشکه به بازار سوخته رفت.',
        en: 'Karim says the quota is cut, yet three barrels went to the burnt market last night.',
      },
      kind: 'clue',
      status: 'open',
      salience: 65,
      links: ['sgt-karim', 'water-first'],
      turn: 0,
    }),
  ]

  const edges: GraphEdge[] = [
    { from: 'mira', to: 'water-first', kind: 'involves' },
    { from: 'mira', to: 'mira-secret', kind: 'involves' },
    { from: 'sgt-karim', to: 'water-first', kind: 'opposes' },
    { from: 'the-bus', to: 'mira', kind: 'hints' },
    { from: 'wrist-cut', to: 'mira', kind: 'hints' },
    { from: 'karim-quota', to: 'water-first', kind: 'hints' },
  ]

  // Who is standing there, and which deadline is already moving, come from the
  // opening — the city is shared, the entry point is not.
  const castHere = characters.map((entry) => {
    const here = opening.present.includes(entry.id as 'mira' | 'sgt-karim' | 'nesa')
    return here
      ? { ...entry, presence: 'present' as const, proximity: 'here' as const, pull: 70 }
      : { ...entry, presence: 'offstage' as const }
  })

  const threadState = missions.map((entry) => {
    if (entry.id === opening.urgent) {
      return { ...entry, status: 'active' as const, urgency: 3 as const }
    }
    // A thread the player has never heard of is not "open" yet.
    return entry.id === 'water-first' && opening.urgent !== 'water-first'
      ? { ...entry, status: 'open' as const, urgency: 2 as const }
      : { ...entry, status: 'open' as const, urgency: Math.min(entry.urgency, 2) as 0 | 1 | 2 }
  })

  const hurts: Condition[] =
    opening.condition === 'wet'
      ? [
          {
            id: 'wet-through',
            title: { fa: 'خیسِ تا کمر', en: 'Soaked to the waist' },
            note: {
              fa: 'شلوارت از آب مخزن سنگین است و باد که بخورد، سردت می‌شود.',
              en: 'Your trousers are heavy with reservoir water; any wind will find you.',
            },
            severity: 'info',
            turns: 5,
          },
        ]
      : opening.condition === 'cold'
        ? [
            {
              id: 'cold-hands',
              title: { fa: 'دستِ سرد', en: 'Cold hands' },
              note: {
                fa: 'انگشت‌هایت آن‌قدر سردند که دکمه و ماشه را با تأخیر پیدا می‌کنی.',
                en: 'Your fingers are cold enough that buttons and triggers arrive late.',
              },
              severity: 'info',
              turns: 4,
            },
          ]
        : []

  const base: GameState = {
    version: 1,
    lang,
    seed,
    turn: 0,
    opening: opening.id,
    scene: {
      day: 1,
      time: opening.time,
      place: opening.place,
      weather: opening.weather,
      threat: opening.threat as GameState['scene']['threat'],
    },
    player: {
      name: { fa: 'تو', en: 'You' },
      vitals: { health: 74, mind: 58, stamina: 41, hunger: 62, thirst: 81 },
      conditions: [...conditions, ...hurts],
      // What a survivor in this city can do before the origin form says anything
      // more specific. The form is what turns this into a trade.
      skills: STARTING_SKILLS,
    },
    inventory,
    relations,
    characters: castHere,
    facts,
    missions: threadState,
    edges,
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
          id: 'place-1',
          name: opening.place,
          note: {
            fa: `${opening.weather.fa} — جایی که چشم باز کردی.`,
            en: `${opening.weather.en} — where you opened your eyes.`,
          },
          day: 1,
          time: opening.time,
        },
        {
          id: 'place-2',
          name: { fa: 'مخزن شرقی', en: 'East reservoir' },
          note: { fa: 'جایی که نامش را شنیده‌ای، نه خودش را دیده‌ای.', en: 'Named to you, never seen.' },
          day: 1,
          time: '03:40',
        },
      ],
    },
    // No opening paragraph ships with the game.
    //
    // It used to: five authored scenes, one per seed, printed before the narrator
    // had said a word. Read once they look like atmosphere; read twice they are a
    // hard-coded story, and a player whose gateway was down got a whole game made
    // of them. The situation below still picks the place, hour, company and
    // deadline — the prose is the narrator's, or there is none.
    log: [],
  }

  // Every session owns its data.
  //
  // The seed used to hand out shared object references (skills, facts, cast), and
  // any system that patched one in place — `mergeSkills`, `rememberFacts` — leaked
  // the previous session into the next one. Deep-cloning the seed once is cheaper
  // than auditing every writer for purity, and it makes "restart" mean restart.
  const owned: GameState = structuredClone(base)

  // The opening row is compiled from the opening situation, never authored by
  // hand — so the deck and the world can never disagree.
  return { ...owned, cards: composeCards(owned) }
}

/**
 * A run as a player gets it: place, hour, company and deadline come from the seed.
 */
export function freshState(lang: 'fa' | 'en', seed = Date.now() % 100000): GameState {
  return seedState(lang, seed, pickOpening(seed).id)
}
