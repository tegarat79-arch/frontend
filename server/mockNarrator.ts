/**
 * A narrator that does not exist, for screenshots and E2E runs.
 *
 * `RAVI_MOCK=1` used to make the API answer 503 and let the *browser* invent the
 * story. The browser no longer has a narrator at all, so the mock has to answer
 * like one — on the server, where it is clearly a fixture and never ships inside
 * the single-file build the player downloads.
 *
 * The prose is deliberately ordinary: it exists to fill a screenshot, and nothing
 * here should ever be mistaken for the model's writing.
 */

const OPENINGS: string[] = [
  'بوی گازوئیل اول می‌آید، بعد سنگینی چیزی که روی سینه‌ات نشسته است. سقف نیمه‌فرو‌ریخته و از شکافش آسمان خاکستری است. کنار تو کسی نشسته و به چیزی در دستش خیره است. سه ساعت تا روشن‌شدن هوا مانده و آب نداری.',
  'روی نیمکت چوبی بیدار می‌شوی، جایی که بخار سقف را چکه‌چکه می‌کند. دو دیگ هنوز روی آتش است و کسی که باید مراقبشان باشد نیست. آن‌طرف، پشت دفتر سهمیه، کسی با انگشت روی اسمی می‌کشد که خط خورده است.',
  'صدای باد از لای حلبی می‌آید و تو با کتت روی کابل‌ها خوابیده‌ای. دستت روی دستگیرهٔ دستگاه است، همان‌جا که دیشب گذاشتی‌اش. بیرون، پایین خط‌الرأس، یک موتور سه بار روشن می‌شود و هر بار خفه می‌شود.',
]

const TURNS: string[] = [
  'دو قدم جلوتر می‌روی و کف دستت را روی دیوار می‌گذاری: سرد است و نمناک. صدایی که شنیدی از این‌طرف نبود.',
  'سرت را برمی‌گردانی. کسی که آن‌جا ایستاده بود حالا نیست، ولی جای پایش روی خاک مانده است.',
  'دستت به چیزی می‌خورد که نباید آن‌جا باشد: پارچه‌ای خیس، پیچیده دور یک چیز سخت. بازش نمی‌کنی، فقط وزنش را می‌سنجی.',
  'هوا بوی فلز می‌دهد. یک ردیف بشکه خالی، و یکی که خالی نیست؛ با نوک پا به آن می‌زنی و صدا از ته می‌آید.',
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
    description: { fa: 'از کسی که آن‌جاست بپرس', en: 'Ask whoever is there' },
    prompt: { fa: 'می‌پرسم دیشب کجا بودی.', en: 'I ask where you were last night.' },
  },
]

let count = 0

export function mockCompletion(body: {
  system?: string
  messages?: Array<{ role: string; content: string }>
}): string {
  // The opening prompt is the one that carries the OPENING section.
  const isOpening = /\bOPENING\b/.test(body.system ?? '')
  // The opening mock repeats the brief it was given, so a screenshot of the yard
  // is a screenshot of the yard rather than of a terminal that is not on screen.
  const brief = body.messages?.[0]?.content ?? ''
  const narration = isOpening
    ? [brief.split('\n').slice(0, 2).join(' '), OPENINGS[count % OPENINGS.length]!].join('\n\n')
    : TURNS[count % TURNS.length]!
  count += 1
  const payload = {
    narration,
    delta: {
      scene: isOpening ? undefined : { time: '05:22' },
      cards: CARDS,
    },
  }
  // `/api/narrate` returns the *message*, not the envelope: same shape the real
  // gateway's `choices[0].message.content` produces.
  return JSON.stringify(payload)
}
