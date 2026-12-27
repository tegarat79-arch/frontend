/**
 * A narrator that does not exist, for screenshots and E2E runs.
 *
 * `RAVI_MOCK=1` used to make the API answer 503 and let the *browser* invent the
 * story. The browser no longer has a narrator at all, so the mock has to answer
 * like one — on the server, where it is clearly a fixture and never ships inside
 * the single-file build the player downloads.
 *
 * It has one job the real model also has on turn one: invent a city. The game ships
 * no cast, no place and no event, so the fixture invents its own — and records them
 * in the delta exactly as the model is told to. The prose is deliberately ordinary:
 * it exists to fill a screenshot, and nothing here should be mistaken for writing.
 */

interface Payload {
  narration: string
  delta: Record<string, unknown>
}

const PLACE = { fa: 'چهارراهِ سیم‌کشی', en: 'The wiring crossroads' }
const WEATHER = { fa: 'بارانِ ریزِ خاک‌آلود', en: 'thin muddy rain' }

const OPENING: Payload = {
  narration:
    'بارانِ ریزِ خاک‌آلود روی صورتت می‌نشیند و تو تازه می‌فهمی که ایستاده‌ای. اینجا خالی است، جز مردی که پشت به تو، سرِ کابلِ بریده زانو زده و با چاقو لاستیکش را می‌تراشد. صدای برق در ستون چراغ یک بار خفه می‌شود، مثل کسی که گلویش را صاف می‌کند. مرد بدون اینکه برگردد می‌گوید: «دیر کردی. تا روشن شود، این‌جا مالِ من است.»',
  delta: {
    scene: { day: 1, time: '02:40', place: PLACE, weather: WEATHER, threat: 2 },
    addCharacters: [
      {
        id: 'cable-man',
        name: { fa: 'یونس بهرامی', en: 'Younes Bahrami' },
        surname: { fa: 'بهرامی', en: 'Bahrami' },
        role: { fa: 'سیم‌کشِ محله', en: 'the district’s wireman' },
        speech: { fa: 'کوتاه، بی‌تعارف', en: 'short, no ceremony' },
        drives: {
          want: { fa: 'شب را روشن بگذراند', en: 'to get through the night lit' },
          fear: { fa: 'که کابل مالِ کسِ دیگری باشد', en: 'that the cable is somebody else’s' },
        },
        agenda: {
          id: 'agenda-cable-man',
          title: { fa: 'کابل را به خانهٔ خودش برساند', en: 'run the cable to his own house' },
          progress: 12,
          onComplete: { fa: 'خانه‌اش روشن می‌شود', en: 'his house lights up' },
          targetId: 'cable-cut',
        },
        presence: 'present',
        pull: 55,
      },
    ],
    addItems: [
      {
        id: 'cut-key',
        name: { fa: 'کلیدی که قفلش را ندارد', en: 'a key without its lock' },
        qty: 1,
        category: 'misc',
        note: {
          fa: 'در جیبت بود وقتی بیدار شدی؛ یادت نیست از کجا.',
          en: 'It was in your pocket when you woke; you do not remember from where.',
        },
      },
    ],
    addMissions: [
      {
        id: 'cable-cut',
        kind: 'event',
        title: { fa: 'کابلِ بریده', en: 'The cut cable' },
        summary: {
          fa: 'کسی کابلِ ستون چراغ را بریده و یونس سرِ آن معامله می‌کند.',
          en: 'Someone cut the lamp post’s cable, and Younes is bargaining over it.',
        },
        status: 'open',
        urgency: 2,
      },
    ],
  },
}

const TURNS: string[] = [
  'دو قدم جلوتر می‌روی و کف دستت را روی دیوار می‌گذاری: سرد است و نمناک. صدایی که شنیدی از این‌طرف نبود.',
  'سرت را برمی‌گردانی. یونس سرش را بلند نمی‌کند، ولی دستش یک لحظه روی کابل می‌ایستد — یعنی شنید.',
  'دستت به چیزی می‌خورد که نباید آن‌جا باشد: پارچه‌ای خیس، پیچیده دور یک چیز سخت. بازش نمی‌کنی، فقط وزنش را می‌سنجی.',
  'هوا بوی فلز می‌دهد. یک ردیف بشکهٔ خالی، و یکی که خالی نیست؛ با نوک پا به آن می‌زنی و صدا از ته می‌آید.',
]

const CARDS = [
  {
    id: 'mock-look',
    kind: 'do',
    title: { fa: 'نگاه کردن', en: 'Look' },
    description: { fa: 'آرام‌تر نگاه کن', en: 'Look more carefully' },
    prompt: { fa: 'آرام نگاه می‌کنم و گوش می‌دهم.', en: 'I look slowly and listen.' },
  },
  {
    id: 'mock-move',
    kind: 'do',
    title: { fa: 'جابه‌جا شدن', en: 'Move' },
    description: { fa: 'به سمت صدا برو', en: 'Go toward the sound' },
    prompt: { fa: 'به سمت صدا می‌روم.', en: 'I go toward the sound.' },
  },
  {
    id: 'mock-ask',
    kind: 'say',
    title: { fa: 'پرسیدن', en: 'Ask' },
    description: { fa: 'از یونس بپرس', en: 'Ask Younes' },
    prompt: { fa: 'می‌پرسم کابل را چه کسی بریده.', en: 'I ask who cut the cable.' },
  },
]

let count = 0

export function mockCompletion(body: {
  system?: string
  messages?: Array<{ role: string; content: string }>
}): string {
  // The opening prompt is the one that carries the OPENING section.
  const isOpening = /\bOPENING\b/.test(body.system ?? '')
  const payload: Payload = isOpening
    ? OPENING
    : { narration: TURNS[count % TURNS.length]!, delta: { scene: { time: '05:22' } } }
  count += 1
  // `/api/narrate` returns the *message*, not the envelope: same shape the real
  // gateway's `choices[0].message.content` produces.
  return JSON.stringify({ ...payload, delta: { ...payload.delta, cards: CARDS } })
}
