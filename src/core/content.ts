/**
 * The starting situation of the default scenario: "خاکستر / Ashfall".
 *
 * Content is authored per-language so the narrator never has to translate the
 * seed world; the model only continues it. Kept in one file on purpose — the
 * whole opening is editorial work, not engine logic.
 */

import type {
  ActionCard,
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

const item = (
  id: string,
  name: Loc,
  qty: number,
  category: Item['category'],
  condition: number,
  note?: Loc,
): Item => ({ id, name, qty, category, condition, ...(note ? { note } : {}) })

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

export function seedState(lang: 'fa' | 'en', seed = Date.now() % 100000): GameState {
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
    item('canteen', { fa: 'قوطی فلزی آب', en: 'Steel canteen' }, 1, 'tool', 62, {
      fa: 'یک سوم پر؛ آبش بوی فلز میدهد.',
      en: 'A third full. The water tastes of the can.',
    }),
    item('pry-bar', { fa: 'میلگرد تیز', en: 'Sharpened rebar' }, 1, 'weapon', 40, {
      fa: 'نوکش خم شده؛ یک ضربه بیشتر از دستش برنمیآید.',
      en: 'Bent tip. One good swing left in it.',
    }),
    item('iodine', { fa: 'بتادین', en: 'Iodine' }, 1, 'med', 80, {
      fa: 'نصف شیشه؛ برای دو زخم دیگر کافی است.',
      en: 'Half a bottle. Two more wounds.',
    }),
    item('ration', { fa: 'بیسکویت فشرده', en: 'Compressed ration' }, 2, 'food', 95),
    item('photo', { fa: 'عکس تاشده', en: 'Folded photo' }, 1, 'misc', 30, {
      fa: 'دو چهره که یکی از آنها را بهسختی به یاد میآوری.',
      en: 'Two faces. You barely remember one of them.',
    }),
    item('battery', { fa: 'باتری قلمی', en: 'AA battery' }, 3, 'tool', 100),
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
    mission({
      id: 'water-first',
      kind: 'mission',
      title: { fa: 'آب، پیش از ظهر', en: 'Water, before noon' },
      summary: {
        fa: 'مخزن محلهٔ شرقی دیشب سوراخ شد. اگر تا ظهر راهی پیدا نکنی، سه روز آب نداری.',
        en: 'The east reservoir was punctured last night. No route by noon means three dry days.',
      },
      status: 'active',
      urgency: 3,
      place: { fa: 'مخزن شرقی', en: 'East reservoir' },
      links: ['sgt-karim', 'mira'],
      expires: { day: 1, time: '12:00' },
      steps: [
        { id: 'reach', title: { fa: 'خودت را به مخزن برسان', en: 'Get to the reservoir' }, done: false },
        { id: 'deal', title: { fa: 'با کریم معامله کن یا از او رد شو', en: 'Deal with Karim, or get past him' }, done: false },
        { id: 'carry', title: { fa: 'آب را برگردان', en: 'Carry the water back' }, done: false },
      ],
      stake: {
        fa: 'اگر نرسی، انبار تو را از فهرست سهمیه حذف میکند.',
        en: 'Miss it, and the depot strikes you off the ration list.',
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

  const cards: ActionCard[] = [
    {
      id: 'listen',
      kind: 'observe',
      title: { fa: 'گوش کن', en: 'Listen' },
      description: {
        fa: 'سرت را به دیوار بتنی بچسبان و صدای شهر را از هم باز کن.',
        en: 'Press your ear to the concrete and separate the city into sounds.',
      },
      prompt: {
        fa: 'چند لحظه بیحرکت میمانم و به صداهای بیرون گوش میدهم.',
        en: 'I stay still for a moment and listen to the sounds outside.',
      },
      cost: { fa: 'چند دقیقه', en: 'A few minutes' },
    },
    {
      id: 'drink',
      kind: 'use',
      title: { fa: 'یک قلپ آب', en: 'A mouthful of water' },
      description: {
        fa: 'از قوطی بنوش؛ تشنگی فرو مینشیند ولی آب کم میشود.',
        en: 'Drink from the canteen. Thirst eases, the water does not come back.',
      },
      prompt: {
        fa: 'قوطی را باز میکنم و یک قلپ کوچک مینوشم.',
        en: 'I open the canteen and take one small mouthful.',
      },
      cost: { fa: 'یک سهم آب', en: 'One share of water' },
    },
    {
      id: 'east-reservoir',
      kind: 'move',
      title: { fa: 'راه بیفت سمت مخزن', en: 'Head for the reservoir' },
      description: {
        fa: 'از کوچهٔ پشتی راه بیفت. کوتاهتر است، ولی زیر سایهبانها چیزی حرکت میکرد.',
        en: 'Take the back alley. Shorter — though something moved under the awnings.',
      },
      prompt: {
        fa: 'وسایلم را جمع میکنم و از کوچهٔ پشتی به سمت مخزن شرقی راه میافتم.',
        en: 'I gather my things and take the back alley toward the east reservoir.',
      },
      cost: { fa: '۴۰ دقیقه', en: '40 min' },
    },
    {
      id: 'ask-mira',
      kind: 'say',
      title: { fa: 'از میرا بپرس', en: 'Ask Mira' },
      description: {
        fa: 'مستقیم بپرس دیشب کجا بود. جوابش را از لحنش بخوان، نه از کلمههایش.',
        en: 'Ask her where she was last night. Read the answer in her voice, not her words.',
      },
      prompt: {
        fa: 'رو به میرا میگویم: «دیشب کجا بودی؟»',
        en: 'I turn to Mira: "Where were you last night?"',
      },
    },
    {
      id: 'check-wrist',
      kind: 'do',
      title: { fa: 'زخم مچ را باز کن', en: 'Unwrap the wrist' },
      description: {
        fa: 'پارچه را باز کن؛ اگر بوی عفونت بدهد، باید بتادین را خرج کنی.',
        en: 'Lift the rag. If it smells wrong, the iodine has to be spent.',
      },
      prompt: {
        fa: 'پارچهٔ دور مچم را باز میکنم و زخم را نگاه میکنم.',
        en: 'I unwrap the cloth around my wrist and look at the cut.',
      },
      cost: { fa: 'بتادین، اگر لازم شد', en: 'Iodine, if it comes to that' },
    },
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

  return {
    version: 1,
    lang,
    seed,
    turn: 0,
    scene: {
      day: 1,
      time: '03:40',
      place: { fa: 'ترمینال متروک', en: 'Dead terminal' },
      weather: { fa: 'خاکسترِ نمناک', en: 'Damp ash' },
      threat: 1,
    },
    player: {
      name: { fa: 'تو', en: 'You' },
      vitals: { health: 74, mind: 58, stamina: 41, hunger: 62, thirst: 81 },
      conditions,
    },
    inventory,
    relations,
    characters,
    facts,
    missions,
    edges,
    cards,
    log: [
      {
        id: 'e0',
        role: 'narrator',
        day: 1,
        time: '03:40',
        place: { fa: 'ترمینال متروک', en: 'Dead terminal' },
        text: {
          fa: 'چشم که باز میکنی، اول بوی گازوئیل است و بعد سنگینی چیزی که روی سینهات نشسته. سقف ترمینال نیمهفروریخته و آسمان از شکافش خاکستری است. کنار تو، میرا نشسته و به چیزی خیره شده که در دستش است. سه ساعت تا روشنشدن هوا مانده و آب نداری.\n\nبلند میشوی. صدای خِرخِر فلزی از انتهای سالن میآید؛ سه بار، مثل همیشه.',
          en: 'You open your eyes to diesel first, then the weight of something sitting on your chest. The terminal roof is half-collapsed and the sky through the break is grey. Beside you Mira sits, staring at whatever is in her hands. Three hours until light, and you have no water.\n\nYou get up. A metallic cough comes from the far end of the hall — three times, as always.',
        },
      },
    ],
  }
}
