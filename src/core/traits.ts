/**
 * What a body can do, described in words and measured in numbers nobody sees.
 *
 * The player reads prose — «آشپزی: کارِ روزمره را از سر میگذرانی» — while the
 * narrator reads the figure behind it (`cooking: 8/20`). That split is the point:
 * a person knows they are good with their hands, not that they are at 62%.
 *
 * Two properties matter more than the exact scale:
 *
 * 1. **Everything is learnable and everything is losable by neglect.** A trade
 *    starts somewhere because the origin form says so, but the street adds to it:
 *    carrying water raises strength, a night spent shivering raises endurance,
 *    lying to a foreman raises deception. Growth is a side effect of what the
 *    player actually does, not a shopping list.
 * 2. **A figure is not a licence.** The resolver still refuses professional work
 *    from untrained hands (`skills.ts → readTask`); the figure only decides how
 *    good the trained hand is.
 *
 * The scale is 0–20 so that "a little better than yesterday" is representable:
 * band boundaries are 0, 1–3, 4–6, 7–9, 10–12, 13–16, 17–20.
 */

import type { GameState, Lang, Loc } from './types.ts'

export type TraitGroup = 'body' | 'hands' | 'field' | 'people'

export interface Trait {
  id: string
  name: Loc
  group: TraitGroup
  /** What kind of work this is, in the player's language, for the status sheet. */
  gloss: Loc
  /** Inputs that train it. Side effects allowed: several traits can grow at once. */
  trains: RegExp
}

const trait = (
  id: string,
  fa: string,
  en: string,
  group: TraitGroup,
  glossFa: string,
  glossEn: string,
  trains: RegExp,
): Trait => ({ id, name: { fa, en }, group, gloss: { fa: glossFa, en: glossEn }, trains })

/**
 * Eighteen competences, chosen because a survivor in this city would actually
 * notice them in themselves or in someone else. Nothing here is a class.
 */
export const TRAITS: Trait[] = [
  // ── body: what the frame can stand ─────────────────────────────────────────
  trait('strength', 'قدرت بدنی', 'Raw strength', 'body',
    'بلند کردن، شکستن، هل دادن', 'lifting, breaking, shoving',
    /بلند می‌کنم|حمل|می‌کشم|هل می‌دهم|می‌شکنم|شانه|وزنه|باری|میله|جدا می‌کنم|کنار می‌کشم|lift|carry|shove|break|haul|pry/i),
  trait('endurance', 'استقامت', 'Endurance', 'body',
    'راه رفتنِ طولانی، سرما، بی‌خوابی', 'long walks, cold, no sleep',
    /راه می‌افتم|می‌دوم|پیاده|ساعت‌ها|تمام شب|سرما|بی‌خواب|حمل|بلند می‌کنم|می‌کشم|می‌برم|walk|run|march|all night|cold|keep going|haul|carry|lift/i),
  trait('agility', 'چالاکی', 'Agility', 'body',
    'بالا رفتن، جاخالی، رد شدن از تنگه', 'climbing, dodging, squeezing through',
    /بالا می‌روم|می‌پرم|جاخالی|می‌خزم|نردبان|لبه|climb|jump|dodge|crawl|ladder|ledge/i),
  trait('stealth', 'بی‌صدایی', 'Moving unseen', 'body',
    'بی‌صدا رفتن، پنهان شدن، شنیدنِ پیش از دیده‌شدن', 'moving quietly, hiding, hearing first',
    /بی‌صدا|پنهان|یواش|دزدکی|دنبالش راه می‌افتم|قایم|quiet|hide|sneak|follow|shadow/i),

  // ── hands: trades ─────────────────────────────────────────────────────────
  trait('technical', 'کار سازه', 'Structural work', 'hands',
    'ستون، تیر، بارِ سقف، داربست', 'columns, beams, load paths, scaffolding',
    // «پل» inside «پله» and «تیر» inside «تیراندازی» were teaching structural
    // engineering to people carrying flour up stairs, so the ambiguous words are
    // pinned to their own contexts.
    /سازه|ستون|تیرِ|تیر سقف|داربست|پلِ|پل |پل‌ها|فونداسیون|سقف|beam|column|girder|scaffold|structural|foundation/i),
  trait('mechanical', 'مکانیک', 'Engines and machines', 'hands',
    'موتور، گیربکس، پمپ، ژنراتور', 'engines, gearboxes, pumps, generators',
    /موتور|گیربکس|پمپ|ژنراتور|دیزل|چرخ‌دنده|engine|gearbox|pump|generator|diesel/i),
  trait('electrical', 'برق', 'Electrical work', 'hands',
    'سیم، فیوز، باتری، مدار', 'wiring, fuses, batteries, circuits',
    /سیم|برق|فیوز|مدار|باتری|ولتاژ|wire|fuse|circuit|battery|voltage/i),
  trait('medical', 'پزشکی و زخم', 'Medicine and wounds', 'hands',
    'بخیه، پانسمان، دارو، شوک', 'stitches, dressings, drugs, shock',
    /بخیه|زخم|پانسمان|بتادین|دارو|نبض|شکم|رگ|suture|stitch|wound|bandage|iodine|pulse|drug/i),
  trait('cooking', 'آشپزی', 'Cooking', 'hands',
    'آتش، آبِ جوش، سهمیه را قابل‌خوردن کردن', 'fire, boiling, making a ration edible',
    /آشپزی|می‌پزم|دیگ|آتش روشن|قابلمه|سوپ|نان می‌پزم|می‌جوشانم|جوشاندن|cook|boil|stew|pot|knead|bake/i),
  trait('shooting', 'شلیک', 'Shooting', 'field',
    'ماشه، نشانه، فاصله، نفسِ آخر', 'trigger, sight picture, range, breath',
    /شلیک|ماشه|نشانه می‌گیرم|نشانه‌گیری|خشاب|تیراندازی|fire|shoot|trigger|aim|magazine/i),
  trait('melee', 'نبرد تن‌به‌تن', 'Hand-to-hand', 'field',
    'فاصلهٔ نزدیک، چاقو، گرفتن و انداختن', 'close range, a blade, grips and throws',
    /مشت|چاقو|کشمکش|هلش می‌دهم|گلاویز|گردنش|پنجه|punch|knife|grapple|throw|choke|wrestle/i),

  // ── field: the street as a skill ──────────────────────────────────────────
  trait('survival', 'زنده ماندن در شهر', 'Surviving the city', 'field',
    'آب، گرما، راهِ برگشت، بی‌صدا ماندن', 'water, warmth, a way back, staying quiet',
    /آب پیدا|پناه|گرما|خطر|جانم را|زنده|کمک|shelter|water|warm|survive|cover|escape/i),
  trait('navigation', 'راهیابی', 'Finding your way', 'field',
    'مسیر، جهت، کوتاه‌ترین راهِ امن', 'routes, bearings, the shortest safe way',
    /مسیر|راه|کوتاه‌ترین|جهت|نقشه|شمال|جنوب|route|path|shortcut|bearing|map|north|south/i),
  trait('scavenging', 'پیدا کردنِ چیز', 'Salvaging', 'field',
    'گشتن، جدا کردنِ چیزِ به‌درد‌خور، حملِ آن', 'searching, picking what is worth it, carrying it',
    /می‌گردم|جست‌وجو|پیدا می‌کنم|جمع می‌کنم|برمی‌دارم|انبار|search|scavenge|salvage|pick up|strip/i),

  // ── people: the skills nobody calls skills ────────────────────────────────
  trait('nerve', 'اعتماد به نفس', 'Nerve', 'people',
    'حرف زدن جلوی جمع، ایستادن، تصمیم گرفتن', 'speaking up, standing still, deciding',
    /می‌گویم|می‌پرسم|اعتراض|می‌ایستم|تصمیم می‌گیرم|جوابش را می‌دهم|tell them|stand|decide|speak up|refuse|ask/i),
  trait('persuasion', 'متقاعد کردن', 'Persuasion', 'people',
    'قرار، معامله، راضی کردنِ کسی که راضی نمی‌شود', 'deals, trades, talking someone round',
    /متقاعد|راضی|پیشنهاد|معامله|قرار|چانه|convince|persuade|offer|deal|bargain/i),
  trait('deception', 'دروغ و بازی دادن', 'Deception', 'people',
    'دروغِ باورپذیر، پنهان کردنِ رد، گفتنِ نیمهٔ راست', 'a believable lie, a covered trace, a half-truth',
    /دروغ|بهانه|ادعا|جا می‌زنم|پنهان می‌کنم|لی|pretend|lie|claim|bluff|cover up/i),
  trait('reading', 'خواندن آدم‌ها', 'Reading people', 'people',
    'دیدنِ ترس، حدسِ نیاز، فهمیدنِ اینکه چه کسی دروغ می‌گوید', 'seeing fear, guessing need, spotting a lie',
    /نگاهش می‌کنم|نگاه می‌کنم|حالش|می‌فهمم|حدس می‌زنم|چهره|لحن|می‌پرسم|سؤال|سوال|watch|read them|notice|guess|tone|face|ask/i),
]

export const TRAIT_IDS = TRAITS.map((entry) => entry.id)

export function traitById(id: string): Trait | undefined {
  return TRAITS.find((entry) => entry.id === id)
}

export function traitName(id: string, lang: Lang): string {
  const found = traitById(id)
  return found ? found.name[lang] : id
}

/** Which traits does this sentence train? Side effects are welcome. */
export function trainedBy(input: string): Trait[] {
  return TRAITS.filter((entry) => entry.trains.test(input))
}

export type TraitBand = 'none' | 'novice' | 'apprentice' | 'working' | 'skilled' | 'professional' | 'master'

export const MAX_LEVEL = 20

/** 0–20 → seven bands. The number is the narrator's; the band is the player's. */
export function bandOf(level: number): TraitBand {
  if (level <= 0) return 'none'
  if (level <= 3) return 'novice'
  if (level <= 6) return 'apprentice'
  if (level <= 9) return 'working'
  if (level <= 12) return 'skilled'
  if (level <= 16) return 'professional'
  return 'master'
}

/**
 * What a band means *for this trade*, so four competences at the same level do
 * not read as one sentence copied four times.
 */
const TRAIT_EDGE: Record<string, { low: Loc; mid: Loc; high: Loc }> = {
  strength: {
    low: { fa: 'یک قوطی را دو دستی بلند میکنی و بعد نفس کم میآوری.', en: 'You lift a tin with both hands and then need a minute.' },
    mid: { fa: 'قوطی و کیسه را تنها جابه‌جا می‌کنی؛ آدمِ سنگین را نه.', en: 'You move a crate or a sack alone; a heavy man, no.' },
    high: { fa: 'چیزی که دو نفر بلند میکنند، تو تنها جابهجا میکنی.', en: 'What takes two people, you move alone.' },
  },
  endurance: {
    low: { fa: 'بعد از نیم ساعت راه، پاهایت جواب نمیدهند.', en: 'Half an hour of walking and your legs stop answering.' },
    mid: { fa: 'یک شیفت کار را تمام می‌کنی و شب خوابت می‌برد.', en: 'You finish a shift of work and sleep at night.' },
    high: { fa: 'می‌توانی تمام شب راه بروی و صبح هم چیزی برای گفتن داشته باشی.', en: 'You can walk all night and still have something left in the morning.' },
  },
  agility: {
    low: { fa: 'از لبهٔ دیوار که بالا میروی، دستت جای درست را نمیشناسد.', en: 'On a wall edge your hand does not know where to hold.' },
    mid: { fa: 'از دیوار کوتاه بالا می‌روی، از لبهٔ باریک نه.', en: 'You get over a low wall, not along a narrow ledge.' },
    high: { fa: 'از جاهایی بالا میروی که دیگران فقط نگاه میکنند.', en: 'You climb places other people only look at.' },
  },
  stealth: {
    low: { fa: 'در سکوت راه میروی و کفشت روی شیشه صدا میدهد.', en: 'You try to be quiet and your shoe finds the glass.' },
    mid: { fa: 'در سایه راه می‌روی؛ زیر نور، همان کفش صدا می‌دهد.', en: 'You move in the shadows; under a lamp the same shoe gives you away.' },
    high: { fa: 'کسی نمیفهمد از کجا آمدی، حتی وقتی رفته باشی.', en: 'Nobody works out where you came from, even after you have gone.' },
  },
  technical: {
    low: { fa: 'میدانی تیر بار دارد، ولی نمیدانی چهقدر.', en: 'You know a beam carries something; not how much.' },
    mid: { fa: 'تیر بار را می‌فهمی؛ حساب سقف را نه.', en: 'You understand a loaded beam; you cannot do the arithmetic for a roof.' },
    high: { fa: 'با یک نگاه میفهمی این سقف تا کِی میماند.', en: 'One look tells you how long a roof will stay up.' },
  },
  mechanical: {
    low: { fa: 'صدا را میشنوی و حدس میزنی از کجاست، همین.', en: 'You hear the noise and guess where it comes from — that is all.' },
    mid: { fa: 'موتور را باز می‌کنی و با کمک دوباره می‌بندی.', en: 'You can open an engine, and close it with help.' },
    high: { fa: 'از صدای موتور میفهمی چه چیزی دارد میشکند.', en: 'You hear the engine and know which part is failing.' },
  },
  electrical: {
    low: { fa: 'میدانی سیم برق دارد و دست نمیزنی.', en: 'You know a wire is live, and you keep your hands off it.' },
    mid: { fa: 'سیم را پیدا می‌کنی و با احتیاط وصل می‌کنی.', en: 'You find the wire and connect it carefully.' },
    high: { fa: 'یک مدار را در تاریکی هم پیدا میکنی و میبندی.', en: 'You can trace and rewire a circuit in the dark.' },
  },
  medical: {
    low: { fa: 'زخم را میشویی و امیدوار میمانی.', en: 'You wash a wound and hope.' },
    mid: { fa: 'زخم را می‌بندی و خونریزی را نگه می‌داری؛ جراحی نه.', en: 'You close a wound and stop the bleeding; surgery, no.' },
    high: { fa: 'از رنگ خون و بویش میفهمی چه چیزی را باید ببندی.', en: 'The colour and smell of blood tell you what to tie off.' },
  },
  cooking: {
    low: { fa: 'سهمیهٔ خشک را با آب گرم میکنی و اسمش را غذا میگذاری.', en: 'You soften a dry ration in warm water and call it food.' },
    mid: { fa: 'از سهمیهٔ خام چیزی می‌پزی که خورده می‌شود.', en: 'Raw rations become something people will eat.' },
    high: { fa: 'از سه چیز بیمزه چیزی میسازی که مردم برایش صف میبندند.', en: 'Three bland things become something people queue for.' },
  },
  shooting: {
    low: { fa: 'ماشه را میکشی و منتظر میمانی ببینی چه شد.', en: 'You pull the trigger and wait to see what happened.' },
    mid: { fa: 'از ده قدم به هدف می‌زنی؛ از پشت بام کمتر.', en: 'You hit at ten paces; from a roof, less often.' },
    high: { fa: 'قبل از شلیک میدانی گلوله کجا مینشیند.', en: 'Before you fire you already know where the round lands.' },
  },
  melee: {
    low: { fa: 'در کشمکش، اول تو زمین میخوری.', en: 'In a grapple you are the first one on the ground.' },
    mid: { fa: 'یک نفر را از سرت رد می‌کنی؛ دو نفر را نه.', en: 'You get past one of them; not two.' },
    high: { fa: 'فاصله را تو تعیین میکنی، نه طرف مقابل.', en: 'You decide the distance, not the other one.' },
  },
  survival: {
    low: { fa: 'آب را پیدا میکنی، اگر خوششانس باشی.', en: 'You find water, if you are lucky.' },
    mid: { fa: 'آب و سرپناه را پیدا می‌کنی، اگر شهر همان شهری باشد که می‌شناسی.', en: 'You find water and shelter, as long as the city is the one you know.' },
    high: { fa: 'قبل از تشنگی میفهمی آب کجاست و کی کم میشود.', en: 'You know where the water is, and when it runs low, before you are thirsty.' },
  },
  navigation: {
    low: { fa: 'دو کوچه که شبیه هم باشند، گم میشوی.', en: 'Two alleys that look alike and you are lost.' },
    mid: { fa: 'راه برگشت را پیدا می‌کنی؛ میان‌بر ناشناس را نه.', en: 'You find the way back; not an unfamiliar shortcut.' },
    high: { fa: 'از روی باد و آفتاب مسیر را میسازی، بیآنکه نقشه داشته باشی.', en: 'You find the route by wind and sun, no map needed.' },
  },
  scavenging: {
    low: { fa: 'چیزها را برمیداری، بعد میفهمی به هیچ دردی نمیخورند.', en: 'You pick things up and find they are worth nothing.' },
    mid: { fa: 'چیز به‌دردخور پیدا می‌کنی؛ خریدار خوب را نه.', en: 'You find something worth carrying; not the buyer who pays for it.' },
    high: { fa: 'در یک انبار خالی، چیزی پیدا میکنی که کسی دنبالش نمیگشت.', en: 'In an empty room you find the one thing nobody thought to look for.' },
  },
  nerve: {
    low: { fa: 'حرف را در سرت میسازی و بعد سرت را پایین میاندازی.', en: 'You build the sentence in your head, then look at the floor.' },
    mid: { fa: 'حرفت را می‌زنی، ولی بلعیدنش وقت می‌برد.', en: 'You say the sentence, and it takes you a while to swallow it.' },
    high: { fa: 'در جمعی که ساکت است، تو حرف را میزنی.', en: 'In a room that has gone quiet, you are the one who speaks.' },
  },
  persuasion: {
    low: { fa: 'پیشنهادت را میگویی و منتظر میمانی کسی جدی بگیرد.', en: 'You make the offer and wait to be taken seriously.' },
    mid: { fa: 'قرار ساده می‌بندی؛ کسی را که تصمیمش را گرفته، نه.', en: 'You close a simple deal; not the one who has already decided.' },
    high: { fa: 'طرف مقابل فکر میکند خودش تصمیم گرفته، ولی تو هدایتش کردی.', en: 'They think they decided; you steered them.' },
  },
  deception: {
    low: { fa: 'دروغت را با جزئیات زیاد میگویی و همین لو میرود.', en: 'You over-explain the lie, and that is what gives it away.' },
    mid: { fa: 'بهانهٔ کوچک باور می‌شود؛ دروغ بزرگ سؤال می‌سازد.', en: 'A small excuse lands; a big lie makes people ask questions.' },
    high: { fa: 'نیمهٔ راست را میگویی و بقیهاش را کسی نمیپرسد.', en: 'You say the true half, and nobody asks the rest.' },
  },
  reading: {
    low: { fa: 'حرفها را میشنوی و لحن را از دست میدهی.', en: 'You hear the words and miss the tone.' },
    mid: { fa: 'می‌فهمی کسی ناراحت است؛ نه که از چه.', en: 'You can tell someone is upset; not why.' },
    high: { fa: 'میفهمی چه کسی دروغ میگوید، قبل از آنکه جملهاش تمام شود.', en: 'You know who is lying before the sentence ends.' },
  },
}

const BAND_PROSE: Record<TraitBand, Loc> = {
  none: {
    fa: 'هیچ‌وقت این کار را نکرده‌ای؛ حتی نمی‌دانی از کجا شروع می‌شود.',
    en: 'You have never done this; you would not know where it starts.',
  },
  novice: {
    fa: 'چند بار امتحان کرده‌ای و هر بار چیزی یاد گرفته‌ای — ولی هنوز دستت می‌لرزد.',
    en: 'You have tried it a few times and learned something each time — but your hands still hesitate.',
  },
  apprentice: {
    fa: 'کارِ روزمره را از سر می‌گذرانی؛ ساده‌ها را می‌دانی و از سخت‌ها دوری می‌کنی.',
    en: 'You can get the ordinary version done; you know the easy half and avoid the hard half.',
  },
  working: {
    fa: 'بدون کمک انجامش می‌دهی؛ خطاهایت دیگر برای خودت هم خطرناک نیستند.',
    en: 'You can do it unaided, and your mistakes are no longer dangerous to yourself.',
  },
  skilled: {
    fa: 'ماهری؛ مردم برای همین کار سراغت می‌آیند.',
    en: 'You are good at it; people come to you for this.',
  },
  professional: {
    fa: 'حرفه‌ای؛ چیزهایی می‌بینی که بقیه در همان نگاه اول نمی‌بینند.',
    en: 'You are a professional: you see things in one look that others miss entirely.',
  },
  master: {
    fa: 'دستِ اولِ شهر؛ برای تو مثل نفس کشیدن است و برای بقیه مثل معجزه.',
    en: 'Among the best in the city; for you it is like breathing, for everyone else a small miracle.',
  },
}

export function bandProse(level: number, lang: Lang, id?: string): string {
  const band = bandOf(level)
  const edge = id ? TRAIT_EDGE[id] : undefined
  const phase: 'low' | 'mid' | 'high' = band === 'none' || band === 'novice' || band === 'apprentice'
    ? 'low'
    : band === 'professional' || band === 'master'
      ? 'high'
      : 'mid'
  if (edge && phase === 'low') return edge.low[lang]
  if (edge && phase === 'high') return edge.high[lang]
  const gloss = id ? traitById(id)?.gloss : undefined
  if (phase === 'mid' && gloss) {
    return lang === 'fa'
      ? `کارِ روزمره را از سر میگذرانی: ${gloss.fa} را بی کمک انجام میدهی، هرچند سخت‌هایش را نه.`
      : `You get the everyday version done: ${gloss.en}, unaided — though not the hard cases.`
  }
  return BAND_PROSE[band][lang]
}

/** The word the narrator uses, so the prose and the figure never disagree. */
export const BAND_WORD: Record<TraitBand, Loc> = {
  none: { fa: 'هیچ', en: 'nothing' },
  novice: { fa: 'تازه‌کار', en: 'a novice' },
  apprentice: { fa: 'مبتدی', en: 'an apprentice' },
  working: { fa: 'کارآمد', en: 'competent' },
  skilled: { fa: 'ماهر', en: 'skilled' },
  professional: { fa: 'حرفه‌ای', en: 'a professional' },
  master: { fa: 'دستِ اول', en: 'the best around' },
}

/**
 * General effects of effort (the user's insight, in one function): the narrator
 * should not need to be told that an hour of hauling is tiring — the engine says
 * what it cost, and how the body changed because of it.
 */
export interface Exertion {
  vitals: { stamina?: number; thirst?: number; hunger?: number }
  /** A lasting complaint, only when the effort has been repeated. */
  condition?: { id: string; title: Loc; note: Loc; severity: 'info' | 'warn'; turns: number }
  /** Plain-language note for the narrator: what this effort did besides its goal. */
  note: Loc
}

const HEAVY =
  /حمل|بلند می‌کنم|می‌کشم|هل می‌دهم|می‌شکنم|می‌دوم|بالا می‌روم|تمام شب|ساعت‌ها|haul|carry|lift|shove|break|run|climb|all night|for hours/i

export function exertionOf(state: GameState, input: string): Exertion | undefined {
  if (!HEAVY.test(input)) return undefined
  // Soreness follows the body, not the calendar. The old rule fired on
  // `(turn + seed) % 3`, which meant a fresh, rested character could ache for no
  // reason and an exhausted one could haul all night without a complaint. Now the
  // work hurts when there was nothing left to spend: below 45 wind it leaves a
  // complaint, below 25 it is the kind that changes what you can do next.
  const wind = state.player.vitals.stamina
  const sore = wind < 45
  return {
    vitals: { stamina: -4, thirst: 1, hunger: 1 },
    ...(sore
      ? {
          condition: {
            id: 'sore-body',
            title: { fa: 'دردِ عضله', en: 'Sore all over' },
            note: {
              fa: 'از کارِ بدنی دیشب، بازو و کمرت گرفته‌اند.',
              en: 'From yesterday’s physical work, your arms and back have stiffened.',
            },
            severity: 'info' as const,
            turns: 4,
          },
        }
      : {}),
    note: {
      fa: 'این کار جسمی بود: نفس و آب برد و کمی به بازو و کمر اضافه کرد.',
      en: 'That was physical work: it took wind and water, and it added a little to arms and back.',
    },
  }
}
