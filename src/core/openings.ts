/**
 * Where a run begins.
 *
 * The city is the same city — that is what makes it a world instead of a slot
 * machine — but a session is not supposed to open on the identical paragraph
 * every time, with the same person sitting beside you and the same deadline on
 * the wall. Each opening below is authored: its own place, its own weather, its
 * own hour, the company that happens to be there, and which of the city's
 * pressures is already ticking. The seed picks one; the origin form then puts the
 * player's own answers into it.
 *
 * Everything else — the water, the ration book, the well — belongs to the city
 * and is shared. Variety here is about *where you come in*, not about a new
 * setting per click.
 */

import type { Loc } from './types.ts'

export type OpeningId = 'terminal' | 'cistern' | 'laundry' | 'relay' | 'yard'

export interface Opening {
  id: OpeningId
  title: Loc
  place: Loc
  weather: Loc
  /** What the clock says when the player opens their eyes. */
  time: string
  /** 0..3 */
  threat: number
  /**
   * Where the session begins, in the words the *narrator* is given — not words
   * the player is shown. Nothing here is printed as the opening paragraph: the
   * model writes that. This is the situation, the hour and the company, so five
   * sessions do not open in the same yard at the same minute.
   */
  brief: Loc
  /**
   * Who is with the player at the start, by *role*. The name is this session's,
   * drawn in `worldgen.ts`; the brief below carries a `{{slot}}` for it.
   */
  present: Array<'companion' | 'gatekeeper' | 'keeper'>
  /** The event that is already running out. */
  urgent: 'water' | 'engine' | 'secret'
  /** Extra complaint the body already has here. */
  condition?: 'wet' | 'cold'
}

const OPENINGS: Opening[] = [
  {
    id: 'terminal',
    title: { fa: 'ترمینال متروک', en: 'Dead terminal' },
    place: { fa: 'ترمینال متروک', en: 'Dead terminal' },
    weather: { fa: 'خاکسترِ نمناک', en: 'Damp ash' },
    time: '03:40',
    threat: 1,
    brief: {
      fa: 'چشم که باز می‌کنی، اول بوی گازوئیل است و بعد سنگینی چیزی که روی سینه‌ات نشسته. سقف ترمینال نیمه‌فرو‌ریخته و آسمان از شکافش خاکستری است. کنار تو، {{companion}} نشسته و به چیزی خیره شده که در دستش است. سه ساعت تا روشن‌شدن هوا مانده و آب نداری.\n\nبلند می‌شوی. صدای خِرخِر فلزی از انتهای سالن می‌آید؛ سه بار، مثل همیشه.',
      en: 'You open your eyes to diesel first, then the weight of something sitting on your chest. The terminal roof is half-collapsed and the sky through the break is grey. Beside you {{companion}} sits, staring at whatever is in her hands. Three hours until light, and you have no water.\n\nYou get up. A metallic cough comes from the far end of the hall — three times, as always.',
    },
    present: ['companion'],
    urgent: 'water',
  },
  {
    id: 'cistern',
    title: { fa: 'پلهٔ مخزن', en: 'Reservoir stair' },
    place: { fa: 'پلهٔ {{water}}', en: 'Stair of {{water}}' },
    weather: { fa: 'بخار بشکه', en: 'Barrel steam' },
    time: '05:10',
    threat: 2,
    brief: {
      fa: 'پلهٔ بتنی مخزن را نشسته‌ای و پاهایت در دو بند انگشت آب است. لامپ کاربید بالای سرت به بشکه‌ای می‌تابد که کسی تازه جابه‌جایش کرده؛ جای خالی‌اش هنوز روی زمین مرطوب است. آن بالا، {{gatekeeper}} با دفترش ایستاده و آرام دو بشکه را می‌شمارد، نه سه تا را.\n\nشمردنش که تمام شود، نوبت توست که توضیح بدهی چرا اینجایی.',
      en: 'You are sitting on the concrete stair of the reservoir with your feet two inches deep in water. The carbide lamp above you lights a barrel somebody has just moved; the empty ring it left on the wet floor is still dark. Up there {{gatekeeper}} stands with his ledger, quietly counting two barrels, not three.\n\nWhen he finishes counting, it is your turn to explain why you are here.',
    },
    present: ['gatekeeper'],
    urgent: 'water',
    condition: 'wet',
  },
  {
    id: 'laundry',
    title: { fa: 'رختشوی‌خانه', en: 'The laundry' },
    place: { fa: 'رختشوی‌خانهٔ زیر بازار', en: 'Laundry under the market' },
    weather: { fa: 'بخار و دودارهٔ زغال', en: 'Steam and coal grit' },
    time: '23:20',
    threat: 1,
    brief: {
      fa: 'روی نیمکت چوبی رختشوی‌خانه بیدار می‌شوی، جایی که بخار، سقف را چکه‌چکه می‌کند. دو دیگ هنوز روی آتش است و کسی که باید مراقبشان باشد نیست. {{keeper}} آن طرف، پشت دفتر سهمیه نشسته و با انگشت روی اسمی می‌کشد که خط خورده؛ اسمی که پسرش نیست.\n\nوقتی سرش را بلند می‌کند، می‌گوید: «دیشب یکی اینجا دنبال تو بود.»',
      en: 'You wake on the wooden bench of the laundry, where the steam drips off the ceiling in a slow rhythm. Two pots are still on the fire and whoever should be watching them is not here. Across the room {{keeper}} sits behind the ration book, tracing a name that has been struck through — a name that is not her son’s.\n\nWhen she looks up she says: "Someone was here last night, asking for you."',
    },
    present: ['keeper'],
    urgent: 'secret',
    condition: 'cold',
  },
  {
    id: 'relay',
    title: { fa: 'اتاق رله', en: 'Relay shed' },
    place: { fa: 'اتاق رلهٔ خط‌الرأس', en: 'Ridge relay shed' },
    weather: { fa: 'باد با خاکستر', en: 'Wind carrying ash' },
    time: '04:50',
    threat: 2,
    brief: {
      fa: 'سقف حلبی اتاق رله با هر باد صدا می‌دهد و تو با کتت روی کابل‌ها خوابیده‌ای. دستت روی دستگیرهٔ دستگاه است، همان‌جا که دیشب گذاشتیش. بیرون، پایین خط‌الرأس، یک موتور سه بار روشن می‌شود و هر بار خفه می‌شود؛ کسی زیر آسمان‌خراش دارد چیزی را امتحان می‌کند.\n\nاین‌جا کسی با تو نیست. این خوب است، تا وقتی که آن موتور چهارمین بار روشن شود.',
      en: 'The tin roof of the relay shed complains with every gust and you have been sleeping on the cables with your coat over you. Your hand is still on the set’s handle, exactly where you left it last night. Below the ridge a truck engine catches three times and dies each time; someone under the tower is testing something.\n\nNobody is up here with you. That is fine — until the engine catches a fourth time.',
    },
    present: [],
    urgent: 'engine',
    condition: 'cold',
  },
  {
    id: 'yard',
    title: { fa: 'حیاط انبار', en: 'Depot yard' },
    place: { fa: 'حیاط پشت فنس', en: 'Yard behind the fence' },
    weather: { fa: 'سرد و بی‌باد', en: 'Cold, and no wind at all' },
    time: '06:30',
    threat: 2,
    brief: {
      fa: 'پشت فنس انبار، لای دو بشکهٔ خالی، به خودت آمده‌ای. هوا سرد است و باد نیست، و همین سکوت است که بیدارت کرده. {{companion}} نزدیک درِ آهنی ایستاده و با تو حرف نمی‌زند. {{gatekeeper}} آن طرف حیاط، با کلیدی در دست، همان‌طور که به تو نگاه می‌کند به {{companion}} هم نگاه می‌کند.\n\nصف سهمیه تا سر کوچه است، و تو هنوز در فهرست نیستی.',
      en: 'You come to behind the depot fence between two empty barrels. It is cold and there is no wind at all, and it is that silence that woke you. {{companion}} stands by the steel door and does not speak to you. Across the yard {{gatekeeper}} holds a key, and looks at {{companion}} the same way he looks at you.\n\nThe ration queue runs to the end of the street, and your name is not on the list yet.',
    },
    present: ['companion', 'gatekeeper'],
    urgent: 'water',
  },
]

export function allOpenings(): Opening[] {
  return OPENINGS
}

/** Stable per seed, uniform enough that five runs do not all open in one place. */
export function pickOpening(seed: number | string): Opening {
  const key = String(seed)
  let hash = 2166136261
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return OPENINGS[Math.abs(hash) % OPENINGS.length]!
}

export function openingById(id: OpeningId | undefined): Opening {
  return OPENINGS.find((opening) => opening.id === id) ?? OPENINGS[0]!
}
