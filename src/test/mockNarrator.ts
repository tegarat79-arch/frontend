/**
 * The scripted narrator — a *test fixture*, not part of the game.
 *
 * It used to ship as the "offline narrator": when the gateway was unreachable the
 * app wrote the story from this file. That was wrong twice over. It produced prose
 * the player had no way to tell from the model's, and it meant the game kept
 * talking while its narrator was absent — hard-coded scenes dressed as a story.
 *
 * Now it lives here, outside the app bundle, with one job: give the turn pipeline
 * something deterministic to run against in tests.
 */

import { makeDecision } from '../core/decisions.ts'
import type { Character, Item } from '../core/types.ts'
import { fnv1a } from '../core/hash.ts'
import { unknownReferences } from '../core/improv.ts'
import { tickClock } from '../core/missions.ts'
import { makeFact } from '../core/memory.ts'
import { analyseRhythm } from '../core/rhythm.ts'
import type { Beat } from '../core/rhythm.ts'
import { wearBand } from '../core/kit.ts'
import type { Inspection } from '../core/kit.ts'
import { consequences, sourceOf } from '../core/ripple.ts'
import type { Attempt } from '../core/resolve.ts'
import type { ActionCard, Channel, DecisionKind, GameState, Loc, NarratorReply } from '../core/types.ts'

const PLACES = {
  terminal: { fa: 'ترمینال متروک', en: 'Dead terminal' },
  alley: { fa: 'کوچهٔ پشتی', en: 'Back alley' },
  reservoir: { fa: 'مخزن شرقی', en: 'East reservoir' },
  market: { fa: 'بازار سوخته', en: 'Burnt market' },
} as const

type Line = { fa: string; en: string }

const LINES: Record<'observe' | 'move' | 'say' | 'use' | 'do', ReadonlyArray<Line>> = {
  observe: [
    {
      fa: 'از فاصلهٔ ده قدم چیزی که انتظار داشتی نیست؛ یک لکهٔ تازه روی بتن است و بویش با بوی این‌جا نمی‌خواند. نگاه می‌کنی و باز نمی‌فهمی.',
      en: 'At ten paces the thing you expected is not there; a fresh mark on the concrete, and its smell does not belong to this room. You look, and still cannot read it.',
    },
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
      fa: 'از پله‌ها پایین می‌روی و پلهٔ هشتم جای پای خودت را پس می‌دهد؛ کسی همین حالا از این‌جا گذشته، در همان جهتی که تو می‌روی.',
      en: 'You take the stairs and the eighth step gives back your own print: somebody passed this way just now, in the direction you are going.',
    },
    {
      fa: 'راهت را از میان آوار باز می‌کنی، آجر به آجر، و آخرش همان‌جایی می‌رسی که شروع کردی؛ فقط حالا دستت زخم است و وقت گذشته.',
      en: 'You clear a way through the rubble brick by brick and end up where you started — only now your hands are cut and the hour is gone.',
    },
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
    {
      fa: 'سؤالت را می‌پرسی و او با سؤال دیگری جواب می‌دهد — نه همانی که پرسیدی، و دقیقاً همانی که نمی‌خواستی کسی از تو بپرسد.',
      en: 'You ask and they answer with a question — not the one you asked, and exactly the one you did not want asked of you.',
    },
    {
      fa: 'حرف را که می‌زنی، اول سکوت است، بعد یک جملهٔ کوتاه که نصفش را نمی‌فهمی، بعد کاری که با دست‌هایش می‌کند تا مجبور نباشد نگاهت کند.',
      en: 'You say it. First silence, then a short sentence you only half catch, then something they do with their hands so they do not have to look at you.',
    },
    {
      fa: 'آنچه می‌گویی به دیوار می‌خورد و برمی‌گردد، کمی بلندتر. یک نفر پشت سرت، درست همان‌جا که باید باشد، بند کفشش را می‌بندد و بلند می‌شود.',
      en: 'What you say hits the wall and comes back a little louder. Behind you, exactly where someone should be, a person finishes tying a boot and stands up.',
    },
  ],
  use: [
    {
      fa: 'درش را باز می‌کنی و لولای زنگ‌زده، پیش از تو، جواب می‌دهد و می‌شکند؛ حالا چیزی هست که باید با دو دست نگهش داری.',
      en: 'You open it and the rusted hinge answers before you do, and breaks; now it is something you have to carry with both hands.',
    },
    {
      fa: 'به آن دست می‌زنی و زبانت را می‌سوزاند: فلز زیر آفتاب، آب را نگه داشته و گرم کرده. یک قلپ هم ندارد که بخوری.',
      en: 'You touch it and it burns your tongue: metal in the sun has held the water and warmed it. Not a mouthful left worth drinking.',
    },
    {
      fa: 'درش را باز می‌کنی. آنچه انتظار داشتی نیست: بوی فلز و کهنگی، و حس اینکه چیزی از دستت کم شد که دیگر برنمی‌گردد.',
      en: 'You open it. It is not what you expected: metal and staleness, and the sense that something left your hands that will not come back.',
    },
    {
      fa: 'برش می‌داری؛ سنگین‌تر از آن است که یادت مانده. چیزی درونش تکان می‌خورد — نه شل، نه محکم: نیمه‌کاره.',
      en: 'You pick it up and it is heavier than you remember. Something inside shifts — not loose, not tight: half-way.',
    },
    {
      fa: 'استفاده‌اش می‌کنی و نتیجه‌اش را روی پوستت حس می‌کنی؛ سوزش، بعد بی‌حسی. بهتر شد، ولی به قیمتی که هنوز نمی‌دانی چقدر است.',
      en: 'You use it and feel the result on your skin: a burn, then numbness. Better — at a price you cannot yet read.',
    },
  ],
  do: [
    {
      fa: 'وزنه را که بلند می‌کنی، از دستت می‌لغزد و لبه‌اش روی انگشتت می‌نشیند؛ چیزی نشکست، جز اعتمادت به دست خودت.',
      en: 'The weight slips as you lift and its edge lands on your finger. Nothing broke, except your trust in your own hands.',
    },
    {
      fa: 'تلاش می‌کنی و مانع جواب نمی‌دهد؛ بعد می‌فهمی که از اول اشتباه ایستاده‌ای و باید از سمت دیگر می‌آمدی. حالا باید برگردی.',
      en: 'You try and the obstacle does not answer; then you see you have been standing on the wrong side and should have come from the other. Now you have to go around.',
    },
    {
      fa: 'دستت را می‌فرستی و چیزی که فکر می‌کردی ثابت است، جابه‌جا می‌شود؛ حالا دو کار داری: همان، و چیزی که با افتادنش شکست.',
      en: 'You reach and the thing you took for fixed shifts. Now you have two jobs: it, and whatever it broke on the way down.',
    },
    {
      fa: 'کار را که شروع می‌کنی، صدایی از آن طرف دیوار می‌آید و دست نگه می‌داری. کسی هست. صبر می‌کنی؛ وقتت را هم صبر می‌خورد.',
      en: 'You start and a sound comes from the other side of the wall, and you hold still. Someone is there. You wait, and the waiting eats the hour.',
    },
    {
      fa: 'شروع می‌کنی و دستت بلد نیست کجا را بگیرد: یک دقیقه بعد هم همان‌جایی هستی که بودی، با کف دستی که می‌سوزد.',
      en: 'You start and your hands do not know where to hold: a minute later you are where you were, with a palm that stings.',
    },
    {
      fa: 'کار را تا نیمه می‌بری و همان‌جا می‌ماند؛ چیزی که لازم داشتی، یک اندازه اشتباه است و تو تا آن لحظه نفهمیده بودی.',
      en: 'You get halfway and it stops there: the thing you needed is one size wrong, and you did not notice until now.',
    },
    {
      fa: 'مسیر را اشتباه حساب می‌کنی و وقتِ کار، خودش را روی انگشتانت می‌سوزاند. کسی هم ندید که تقصیر ابزار بود، نه تو.',
      en: 'You misjudge the angle and the work burns itself onto your fingers. Nobody saw that it was the tool, not you.',
    },
    {
      fa: 'دستت را دراز می‌کنی و کار را انجام می‌دهی. ساده‌تر از آن بود که فکر می‌کردی، و همین نگران‌کننده است. چیزی که ساده باشد، معمولاً قبلاً انتخاب شده است.',
      en: 'You reach out and do it. It is easier than you expected, which is the worrying part. Anything this easy has usually been chosen for you already.',
    },
    {
      fa: 'پارچه را کنار می‌زنی. زخم تمیز نیست. لبش قرمز است و بویش آن بوی همیشگی نیست. باید تصمیم بگیری چند قطره از شیشهٔ بتادین را خرج کنی.',
      en: 'You lift the cloth. The cut is not clean. Its edge is red and the smell is not the usual one. You have to decide how many drops of iodine to spend.',
    },
    {
      fa: 'انگشتانت را روی سطح می‌کشی و گرد و خاک، رد دستت را نگه می‌دارد. اینجا چیز زیادی نیست، ولی چیزی که هست، تازه دست‌خورده است.',
      en: 'You draw your fingers across the surface and the dust keeps the print. There is not much here, but what there is was handled recently.',
    },
    {
      fa: 'کار را انجام می‌دهی و به همان سادگی نمی‌شود که فکر می‌کردی: یک جای مسیر همیشه گیر می‌کند و یاد می‌گیری با دست دیگر فشار بیاوری.',
      en: 'You do it and it is not as simple as you thought: the same spot catches every time, and you learn to push with the other hand.',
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
      fa: 'سایه‌ای که در کوچه بود حالا سرِ خیابان است. حرکت نکرده — منتقل شده. و تو بین او و تنها راه بیرون ایستاده‌ای.',
      en: 'The shadow from the alley is now at the head of the street. It did not move — it relocated. And you are between it and the only way out.',
    },
    {
      fa: 'پارچهٔ دور مچت دو گره دارد و تو فقط یک گره بلدی. یک بار بازش کرده‌اند و دوباره بسته‌اند — بی‌آنکه چیزی از زخم کم شود.',
      en: 'The wrap on your wrist has two knots and you only know one. Someone opened it and retied it — without taking anything from the wound.',
    },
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
      fa: 'در جیب کاپشنت کاغذی هست که خودت ننوشته‌ای: سه اسم، و اسم دوم مال توست.',
      en: 'In your coat pocket is a slip you did not write: three names, and the second one is yours.',
    },
    {
      fa: 'شمارهٔ روی دیوار را با فهرست کوتاه ذهنت مقایسه می‌کنی: یکی از آن سه نفر، ساعت سه و نیم اینجا بوده است.',
      en: 'You check the number on the wall against your short list: one of those three was here at half past three.',
    },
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
      fa: 'قیمت آب در بازار سوخته همین یک ساعت دو برابر شده. یعنی کسی می‌داند مخزن چه دارد — و تو هنوز لب به آن نزده‌ای.',
      en: 'The price of water at the burnt market doubled this hour. Someone knows what the reservoir holds — and you have not even reached it.',
    },
    {
      fa: 'دورتر، جایی که کوچه به خیابان می‌رسد، سگ‌ها یک‌باره ساکت می‌شوند. سکوتشان همیشه یعنی یک نفر آمده است.',
      en: 'Further off, where the alley meets the street, the dogs go quiet at once. Their silence always means someone has come.',
    },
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
      fa: 'سرت را تکیه می‌دهی و چشم می‌بندی. بوی باران کهنه در هوا هست؛ چیزی که دو سال است نباید باشد.',
      en: 'You lean your head back and close your eyes. There is old rain in the air — something that should not have existed for two years.',
    },
    {
      fa: 'چراغ‌قوه را خاموش می‌کنی. در تاریکی، سرانگشتت جای زخم مچ را پیدا می‌کند، بی‌آنکه نگاه کنی — بدنت چیزی را به یاد دارد که تو نداری.',
      en: 'You kill the torch. In the dark your fingertip finds the wrist cut without looking — your body remembers something you do not.',
    },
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
/** Work attempted without the training for it: wrong order, wrong tool, wrong hands. */
const UNSKILLED_LINES: ReadonlyArray<Line> = [
  {
    fa: 'دستت راه را نمی‌داند. کار را شروع می‌کنی و همان قدم اول غلط است: ابزار در جای خودش نمی‌نشیند، ترتیب کار را نمی‌دانی، و چیزی که باید محکم بماند زیر دستت نرم می‌شود. تخصصش را نداری — و این هشدار کوچکی نیست: همین‌جا کسی هست که می‌داند، یا راهی هست که آماتور هم از آن رد شود.',
    en: 'Your hands do not know the way. You start, and the first step is already wrong: the tool does not seat, the order is wrong, and the thing that was supposed to hold gives under your palm. You have no training for this — and that is not a small warning: either someone here knows, or there is a road an amateur can still take.',
  },
  {
    fa: 'کار را طوری شروع می‌کنی که به نظر منطقی می‌آید، و همان‌جاست که اشتباه می‌شود: چیزی که باز شد، دیگر بسته نمی‌شود، و پیچ‌های اضافه روی زمین می‌مانند — یک عدد کم. کسی که این را ساخته، ترتیبی داشته که تو نداری.',
    en: 'You start in the way that looks reasonable, and that is where it goes wrong: what opened will not close again, and the spare screws stay on the ground — one short. Whoever built this had an order you do not have.',
  },
  {
    fa: 'دستت به کار می‌رود و مغزت عقب می‌ماند. نصفِ کار انجام شده است و نصفِ دیگرش را نمی‌دانی از کجا شروع کنی؛ و حالا چیزی که سر جایش بود، سر جایش نیست و صدای شل‌شدنش را می‌شنوی.',
    en: 'Your hands go to work and your head stays behind. Half the job is done and you do not know where the other half starts; and now something that was in place is not, and you can hear it come loose.',
  },
]

/** Said to a room that does not contain the person the player is talking to. */
const ABSENT_LINES: ReadonlyArray<Line> = [
  {
    fa: 'حرف را می‌زنی و جواب از جای خالی می‌آید. آن آدم اینجا نیست؛ کسی که باید بشنود، نمی‌شنود — و حالا یک نفر دیگر شنیده است.',
    en: 'You say it and the answer comes from an empty place. They are not here; whoever needed to hear it did not — and someone else did.',
  },
  {
    fa: 'اسمش را می‌گویی و اسم، توی این اتاق، فقط اسم است. گرد و خاکی که تکان می‌خورد نشان می‌دهد صدایت بلندتر از آن بود که لازم داشت.',
    en: 'You say their name and, in this room, a name is only a name. The dust moves, which tells you that your voice was louder than it needed to be.',
  },
  {
    fa: 'رو به جایی حرف می‌زنی که کسی در آن نیست. حرف نصفه می‌ماند، و نصفهٔ دیگرش را با خودت تمام می‌کنی، آرام، طوری که کسی نشنود — و یک نفر شنید.',
    en: 'You speak to a place where nobody is. The sentence stops half-way, and you finish the other half inside your own head, quietly, so nobody hears — and somebody did.',
  },
]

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
    {
      fa: 'سه کوچه را پشت سر می‌گذاری و هر سه بوی یک چیز را می‌دهند: گازوئیل سوخته. مسیرت را عوض می‌کنی، و وقت همان‌جا می‌ماند، توی کوچهٔ دوم.',
      en: 'Three alleys behind you, all smelling of the same thing: burnt diesel. You change route, and the time stays behind in the second one.',
    },
    {
      fa: 'قدم‌هایت را تا سر کوچه می‌شمری: چهل‌وهشت. بیرون که می‌رسی، ماشین مرده‌ای کنار جوی ایستاده و کسی زیرش خوابیده — یا خودش را خواب زده.',
      en: 'You count your steps to the corner: forty-eight. Outside, a dead car sits by the gutter and someone is asleep under it — or pretending to be.',
    },
  ],
  say: [
    {
      fa: 'حرف را که می‌زنی، جواب نمی‌گیری. فقط نگاهت می‌کند، طولانی‌تر از آنکه راحت باشد، و بعد از کنارت رد می‌شود. حالا می‌داند که تو می‌خواهی بدانی.',
      en: 'You say it and get nothing back. They just look, longer than is comfortable, then walk past. Now they know that you want to know.',
    },
    {
      fa: 'سؤالت را می‌پرسی و او با سؤال دیگری جواب می‌دهد — نه همانی که پرسیدی، و دقیقاً همانی که نمی‌خواستی کسی بپرسد.',
      en: 'You ask and they answer with a different question — not the one you asked, and exactly the one you did not want asked back.',
    },
    {
      fa: 'حرف را که می‌زنی، اول سکوت است، بعد یک جملهٔ کوتاه که نصفش را نمی‌فهمی، بعد کاری که با دست‌هایش می‌کند تا مجبور نباشد نگاهت کند.',
      en: 'You say it. First silence, then a short sentence you only half catch, then something they do with their hands so they do not have to look at you.',
    },
  ],
  use: [
    {
      fa: 'دستت به چیزی می‌خورد که همراهت نیست. جای خالی‌اش را روی کمربند حس می‌کنی و برای اولین بار مطمئن می‌شوی که دیشب بیشتر از یک چیز از دست داده‌ای.',
      en: 'Your hand closes on something that is not on you. You feel the empty place on the belt, and for the first time you are sure last night took more than one thing.',
    },
    {
      fa: 'برش می‌داری؛ سنگین‌تر از آن است که یادت مانده. چیزی درونش تکان می‌خورد — نه شل، نه محکم: نیمه‌کاره.',
      en: 'You pick it up and it is heavier than you remember. Something inside shifts — not loose, not tight: half-way.',
    },
    {
      fa: 'دستت می‌لغزد و ابزار از میان انگشتانت رد می‌شود. یک خراش روی بند انگشت می‌ماند و لبهٔ تیغ بوی فلز و خون می‌دهد.',
      en: 'Your grip slips and the tool passes between your fingers. A scratch across the knuckle, and the blade now smells of metal and blood.',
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

/**
 * The fallback's right to invent. Each entry is a *world* detail — a thing, a
 * place, a trace — never a fact about what the character knows. Whatever is
 * invented here is written into the ledger in the same turn, so it becomes canon
 * and the next turn has to be consistent with it.
 */
/**
 * A stranger or a thing the player just pointed at, built on the spot. Concrete
 * on purpose: the system prompt asks for material, size, smell and previous
 * owner, and the fallback is held to the same standard it holds the model to.
 */
const UNKNOWN_BUILDS: ReadonlyArray<{ fa: string; en: string }> = [
  {
    fa: 'مردی است لاغر، با دستکش‌های بریده و کلیدی که با نخ به کمربندش بسته شده. بوی روغن سوخته می‌دهد و دستش را روی دهانش گرفته — نه از سرما.',
    en: 'A thin man, cut-off gloves, a key tied to his belt with string. He smells of burnt oil and keeps a hand over his mouth — not from the cold.',
  },
  {
    fa: 'زنی است که چادرش را مثل بقچه بسته و در آن سیم و فلز است، نه پارچه. وقتی نگاهش می‌کنی، سرش را نمی‌گرداند؛ فقط محکم‌تر بقچه را می‌گیرد.',
    en: 'A woman carries her shawl bundled like a sack, and inside it is wire and metal, not cloth. When you look at her she does not turn away; she only holds the bundle tighter.',
  },
  {
    fa: 'یک نوجوان با چراغ‌قوه‌ای که باتری‌اش با سیم بیرون وصل شده؛ چراغ را به سمت تو گرفته و لیوان حلبی در دست دیگرش است. کلاه‌اش اسم دو نفر را دارد، یکی‌شان خط خورده.',
    en: 'A teenager, torch wired to an external battery, pointed at you, tin cup in the other hand. Two names on the cap, one crossed out.',
  },
]

/**
 * A clue the fallback can honestly invent: it must be *about something that is in
 * the room right now*, or it is a carousel of four sentences dressed as a world.
 *
 * The old version indexed a four-line bank by turn number, so a 120-turn session
 * produced the same chalk number, the same footprints and the same punctured tin
 * over and over, attached to whatever the player happened to be doing. Here the
 * material comes out of the state — the person in front of you, the place you are
 * standing in, the thread that is still open — and the hash only decides which
 * true observation to report when several are available.
 */
/** A stable, readable key for where the player is standing. */
function placeKey(state: GameState): string {
  return String(fnv1a(state.scene.place.fa) % 997)
}

function inventFromWorld(state: GameState, seed: number): Loc {
  const present = state.characters.find((character) => character.presence === 'present' && character.alive !== false)
  const near = state.characters.find((character) => character.proximity === 'near' && character.alive !== false)
  const thread = state.missions.find((mission) => mission.status === 'active') ?? state.missions.find((mission) => mission.status === 'open')
  const place = state.scene.place
  const pool: Loc[] = []

  if (present) {
    pool.push({
      fa: `لبهٔ پنجره دو خط تازه دارد: ${present.name.fa} دو بار به سمت ${place.fa} سر برگردانده و هر دو بار دستش را عقب کشیده.`,
      en: `Two fresh lines on the window ledge: ${present.name.en} turned toward ${place.en} twice, and pulled their hand back both times.`,
    })
    pool.push({
      fa: `روی میز، بشقابِ نیمه‌خورده‌ای است که ${present.name.fa} کنار گذاشته — دو قاشق، نه یک قاشق. کسی منتظر کسی بوده.`,
      en: `On the table, a half-eaten plate ${present.name.en} set aside — two spoons, not one. Someone was waiting for someone.`,
    })
  }

  if (thread) {
    pool.push({
      fa: `گوشهٔ ${place.fa}، با گچ، خطی کشیده شده و بعد پاک شده: کسی جای ${thread.title.fa} را روی زمین علامت زده، و بعد نظرش عوض شده.`,
      en: `In the corner of ${place.en}, a chalk line drawn and wiped: someone marked out where ${thread.title.en} would happen, then changed their mind.`,
    })
  }

  if (near) {
    pool.push({
      fa: `جای پایی در خاکستر، به سمت دیوار، و بعد هیچ — از ${near.name.fa} است، یا کفشی به اندازهٔ او. کسی آنجا ایستاده و برنگشته.`,
      en: `A footprint in the ash, heading into the wall, then nothing — ${near.name.en}’s, or a boot the same size. Someone stood there and did not come back.`,
    })
  }

  if (!pool.length) {
    pool.push({
      fa: `در ${place.fa} چیزی تازه است و تو نمی‌دانی چه: خاکسترِ روی زمین به یک سمت رفته، مثل چیزی که کشیده شده باشد.`,
      en: `Something in ${place.en} is new and you cannot name it: the ash on the floor has moved one way, as if something was dragged.`,
    })
  }

  return pool[fnv1a(`${seed}:${present?.id ?? '-'}:${thread?.id ?? '-'}:${place.fa}`) % pool.length]!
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

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length] as T
}

/**
 * Rotate a fixture bank without repeating the previous turn. A fallback narrator
 * that says the same sentence twice is worse than one that says something plain,
 * so the index moves on when the last line already used it.
 */
/**
 * Pick a template the session has not already used. Avoiding only the previous
 * line is not enough: with three variants and twenty turns, a player still reads
 * the same sentence twice. So the check is against everything still in the
 * thread, and when every variant has been used, the one seen longest ago wins.
 */
function pickFresh<T extends { fa: string }>(list: ReadonlyArray<T>, index: number, recent: string[]): T {
  const used = recent.join('\n')
  for (let step = 0; step < list.length; step += 1) {
    const candidate = list[(index + step) % list.length]!
    if (!used.includes(candidate.fa)) return candidate
  }
  let best = list[index % list.length] as T
  let bestAt = Number.POSITIVE_INFINITY
  for (const candidate of list) {
    const at = used.lastIndexOf(candidate.fa)
    if (at < bestAt) {
      best = candidate
      bestAt = at
    }
  }
  return best
}

/**
 * A grounding clause: one true thing about *this* moment, read off the state.
 *
 * The fallback's fixtures are written prose, and written prose repeats. What
 * saves a long session is that the sentence after the fixture is built from the
 * body, the bag, the noise the player has made and the clock — so the paragraph
 * is never the same paragraph, even when the shape of it is.
 */
function groundingLine(state: GameState, index: number, recent: string[]): Loc {
  const vitals = state.player.vitals
  // Only gear wears in a way you have to fix: a ration does not need repair.
  const worn = state.inventory
    .filter((item) => ['tool', 'weapon', 'misc'].includes(item.category))
    .filter((item) => (item.wear ?? 100) < 60)
    .sort((a, b) => (a.wear ?? 100) - (b.wear ?? 100))[0]
  const topCondition = state.player.conditions[0]
  const noise = state.world.attention
  const clauses: Array<{ ok: boolean; fa: string; en: string }> = [
    {
      ok: vitals.thirst >= 55,
      fa: 'دهانت خشک است و زبانت به کامت می‌چسبد؛ از صبح چیزی ننوشیده‌ای.',
      en: 'Your mouth is dry and your tongue sticks to the roof of it; you have not drunk since morning.',
    },
    {
      ok: vitals.hunger >= 55,
      fa: 'معده‌ات بی‌دلیل صدا می‌دهد و یادت می‌آورد آخرین چیزِ خورده‌ات چهقدر کوچک بود.',
      en: 'Your stomach makes a sound for no reason and reminds you how small the last thing you ate was.',
    },
    {
      ok: Boolean(worn),
      fa: `${worn ? worn.name.fa : ''} روی کمرت سنگینی می‌کند و می‌دانی باید یک روز درستش کنی.`,
      en: `The ${worn ? worn.name.en : 'thing'} on your belt sits heavy and you know it needs a proper day of work.`,
    },
    {
      ok: noise >= 30,
      fa: 'یک نفر بیرون از این دیوارها، همین حالا، اسم تو را می‌داند.',
      en: 'Someone outside these walls knows your name now, at this hour.',
    },
    {
      ok: Boolean(topCondition),
      fa: `${topCondition ? topCondition.title.fa : ''} هنوز با توست؛ هر کاری که بکنی، از پشتِ همین انجامش می‌دهی.`,
      en: `The ${topCondition ? topCondition.title.en : 'condition'} is still with you; whatever you do, you do it from behind it.`,
    },
    {
      ok: state.scene.threat >= 2,
      fa: 'هیچ صدایی نیست، و سکوتِ اینجا معمولاً یعنی یک نفر ایستاده و نفسش را نگه داشته.',
      en: 'There is no sound, and silence here usually means someone is standing still and holding their breath.',
    },
    {
      ok: true,
      fa: `ساعت از ${state.scene.time.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit)} گذشته و ${state.scene.place.fa} با همان بوی کهنه‌اش پابرجاست.`,
      en: `It is past ${state.scene.time}, and the ${state.scene.place.en} is still standing with the same old smell in it.`,
    },
  ]
  const used = recent.join('\n')
  const live = clauses.filter((clause) => clause.ok && !used.includes(clause.fa))
  const pool = live.length ? live : clauses.filter((clause) => clause.ok)
  const picked = pool[index % pool.length] ?? clauses[clauses.length - 1]!
  return { fa: picked.fa, en: picked.en }
}

interface OfflineOptions {
  state: GameState
  input: string
  card?: ActionCard
  channel?: Channel
  /** The engine's adjudication, when the turn went through a check. */
  attempt?: Attempt
  /** The engine's answer, when the player handled a piece of gear. */
  inspection?: Inspection
}

/**
 * The first paragraph — invented, not looked up.
 *
 * This mock stands in for the model when the app runs offline, so it has to do the
 * one thing the real narrator does on turn one: put a city around the player. The
 * names below are the mock's own invention, the way a model's would be; the game
 * ships no cast, no place and no event of its own. The player's own words win —
 * if they said where they are, that is where this opens.
 */
function firstParagraph(state: GameState): NarratorReply {
  const mine = state.origin?.start
  const place = mine && (mine.fa || mine.en) ? mine : { fa: 'چهارراهِ سیم‌کشی', en: 'The wiring crossroads' }
  const narrator: { fa: string; en: string } = {
    fa: `بارانِ ریزِ خاک‌آلود روی صورتت می‌نشیند و تو تازه می‌فهمی که ایستاده‌ای. اینجا خالی است، جز مردی که پشت به تو، سرِ کابلِ بریده زانو زده و با چاقو لاستیکش را می‌تراشد. صدای برق در ستون چراغ خفه می‌شود، یک بار، مثل کسی که گلویش را صاف می‌کند. مرد بدون اینکه برگردد می‌گوید: «دیر کردی. تا روشن شود، این‌جا می‌شود ملکِ من.»`,
    en: `Thin muddy rain settles on your face and you notice you are standing up. This place is empty except for a man with his back to you, on his knees at a cut cable, shaving its rubber with a knife. The current dies in the lamp post once, like someone clearing their throat. Without turning he says: "You're late. By first light this is mine."`,
  }
  const person: Character = {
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
      onComplete: { fa: 'خانه‌اش روشن می‌شود و محل می‌فهمد', en: 'his house lights up and the block knows' },
      targetId: 'cable-cut',
    },
    presence: 'present',
    pull: 55,
  }
  const item: Item = {
    id: 'cut-key',
    name: { fa: 'کلیدی که قفلش را ندارد', en: 'a key without its lock' },
    qty: 1,
    category: 'misc',
    note: { fa: 'در جیبت بود وقتی بیدار شدی؛ یادت نیست از کجا.', en: 'It was in your pocket when you woke; you do not remember from where.' },
  }
  return {
    narration: narrator[state.lang],
    delta: {
      scene: {
        day: 1,
        time: '02:40',
        place,
        weather: { fa: 'بارانِ ریزِ خاک‌آلود', en: 'thin muddy rain' },
        threat: 2,
      },
      addCharacters: [person],
      addItems: [item],
      addMissions: [
        {
          id: 'cable-cut',
          kind: 'event',
          title: { fa: 'کابلِ بریده', en: 'The cut cable' },
          summary: {
            fa: 'کسی کابلِ ستون چراغ را بریده و یونس دارد سرِ آن معامله می‌کند.',
            en: 'Someone cut the lamp post’s cable, and Younes is bargaining over it.',
          },
          status: 'open',
          urgency: 2,
        },
      ],
    },
  }
}

/** Deterministic narration + delta for the current turn. */
/**
 * The inner voice is not a fortune teller. It gets the character's own words and
 * one thing they already know, and it thinks from there — nothing about the
 * street it has not seen.
 */
function mindVoice(state: GameState, lastText = ''): Line {
  const trim = (text: string) => text.trim().replace(/[.،؛!؟]+$/u, '')
  const origin = state.origin
  const self = trim(
    origin?.past[state.lang] ??
      (state.lang === 'fa' ? 'هنوز چیزی از خودت نگفته‌ای' : 'you have not said who you are'),
  )
  const temperament = trim(origin?.temperament[state.lang] ?? '')
  const known = [...state.facts]
    .filter((fact) => fact.status !== 'resolved' && !fact.offscreen)
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.salience - a.salience)
  const fact = known[0]?.text[state.lang] ?? (state.lang === 'fa' ? 'هنوز چیزی نمی‌دانی' : 'you know nothing yet')
  const second = known[1]?.text[state.lang]
  const trade = state.player.skills.find((skill) => skill.level >= 2)?.name[state.lang]
  const body =
    state.player.vitals.thirst > 70
      ? state.lang === 'fa'
        ? 'زبانت به سقف دهانت چسبیده'
        : 'your tongue is stuck to the roof of your mouth'
      : state.player.vitals.stamina < 35
        ? state.lang === 'fa'
          ? 'پاهایت سنگین‌اند و نفس کم داری'
          : 'your legs are heavy and you are short of breath'
        : state.lang === 'fa'
          ? 'بدنت هنوز جواب می‌دهد'
          : 'your body still answers'

  const shapes: Line[] = [
    {
      fa: `تو همان کسی هستی که ${self}. پس چرا دستت وقتی این را می‌گویی می‌لرزد؟\n\nیک چیز را می‌دانی: ${fact}\n\nو یک چیز را نه — و همان یک چیز است که تا صبح بیدارت نگه می‌دارد.`,
      en: `You are the one who ${self}. So why does your hand shake when you say it?\n\nOne thing you know: ${fact}\n\nAnd one thing you do not — and that is the thing keeping you awake.`,
    },
    {
      fa: `«${temperament || (state.lang === 'fa' ? 'همان‌قدر که خودت گفتی' : 'as much as you said')}» — این را خودت دربارهٔ خودت گفته‌ای. حالا همین آدم باید تصمیم بگیرد.\n\nمی‌دانی: ${fact}\n\nاگر راست باشد، کدام حرف قبلی‌ات دیگر راست نیست؟`,
      en: `“${temperament || 'as much as you said'}” — your own words about yourself. Now that person has to decide.\n\nYou know this: ${fact}\n\nIf it is true, which earlier sentence of yours is not?`,
    },
    {
      fa: `${trade ? `دستت کارِ ${trade} را بلد است؛ سرت هنوز نه.` : 'سرت هنوز عادت ندارد آرام بگیرد.'}\n\nبرمی‌گردی به تنها چیزی که مطمئنی: ${fact}\n\nهمین کافی است که بلند شوی، یا کافی نیست که بمانی. کدام؟`,
      en: `${trade ? `Your hand knows ${trade}. Your head does not yet.` : 'Your head has not learned to stay quiet yet.'}\n\nYou go back to the one thing you are sure of: ${fact}\n\nIt is enough to get up, or not enough to stay. Which?`,
    },
    {
      fa: `${body.charAt(0).toUpperCase()}${body.slice(1)}. ${second ? `و آن چیز دوم که کنار گذاشته‌ای: ${second}` : 'و هیچ چیز دومی نداری که به آن تکیه کنی.'}\n\nکدام را اول می‌گذاری: بدنت را، یا آن چیزی که از آن فرار می‌کنی؟`,
      en: `${body.charAt(0).toUpperCase()}${body.slice(1)}. ${second ? `And the second thing you have set aside: ${second}` : 'And you have no second thing to lean on.'}\n\nWhich do you deal with first: your body, or the thing you are avoiding?`,
    },
    {
      fa: `این را در سرت می‌چرخی: اگر آن شب جای دیگری بودی، حالا این‌جا نبودی.\n\n${fact}\n\nیک نفر این را می‌داند و او حرف نمی‌زند. اسمش را که می‌آوری، چه حسی داری؟`,
      en: `You turn this over: if you had been somewhere else that night, you would not be here now.\n\n${fact}\n\nOne person knows this and is not talking. When you bring their name to mind, what do you feel?`,
    },
    {
      fa: `${temperament ? `تو کسی هستی که ${temperament} — و همین باعث شد دیشب سکوت کنی.` : 'دیشب سکوت کردی و هنوز دلیلش را نگفته‌ای.'}\n\nآن‌چه را که واقعاً می‌دانی: ${fact}\n\nاگر امشب هم سکوت کنی، فردا چه چیزی عوض می‌شود؟`,
      en: `${temperament ? `You are someone who is ${temperament} — and that is why you stayed quiet last night.` : 'You stayed quiet last night and have not said why.'}\n\nWhat you actually know: ${fact}\n\nIf you stay quiet tonight as well, what changes tomorrow?`,
    },
  ]

  // Deterministic, but never the line the player just read.
  for (let offset = 0; offset < shapes.length; offset += 1) {
    const shape = shapes[(state.turn + offset) % shapes.length]!
    if (shape[state.lang] !== lastText) return shape
  }
  return shapes[0]!
}

export function scriptedReply({
  state,
  input,
  card,
  channel = 'scene',
  attempt,
  inspection,
}: OfflineOptions): NarratorReply {
  const seed = fnv1a(`${state.seed}:${state.turn}:${input}`)
  const narratorLines = state.log.filter((entry) => entry.role === 'narrator')
  const lastText = narratorLines.at(-1)?.text[state.lang] ?? ''
  // What the player can still see, not just the line above: repetition is only
  // noticeable while it is on screen.
  const recentLines = narratorLines.slice(-10).map((entry) => entry.text[state.lang])

  // Nothing has been written yet: this is the first paragraph, and the world it
  // stands in does not exist until it is written here.
  if (
    state.turn === 0 &&
    state.log.length === 0 &&
    state.characters.length === 0 &&
    state.missions.length === 0 &&
    !inspection &&
    channel === 'scene'
  ) {
    return firstParagraph(state)
  }

  // Handling gear is a scene of its own: the answer comes from the engine, so
  // the fallback narrates the discovery rather than a status readout.
  if (inspection) {
    const name = inspection.item.name[state.lang]
    const finding = inspection.finding[state.lang]
    const cost =
      state.lang === 'fa'
        ? inspection.band === 'sound'
          ? 'حالا می‌دانی چه داری — این خودش چیزی است که تا امروز نداشتی.'
          : inspection.wasHidden
            ? 'آن یک شلیک را برای وقتی نگه دار که فاصله‌ات کمتر از بیست قدم است.'
            : 'باید تصمیم بگیری: وقت بگذاری و درستش کنی، یا با همین جلو بروی.'
        : inspection.band === 'sound'
          ? 'Now you know what you are carrying — which is more than you had this morning.'
          : inspection.wasHidden
            ? 'Save that one shot for when the distance is under twenty paces.'
            : 'You have to decide: spend the time to fix it, or go on with it as it is.'
    const ORDER: Record<string, number> = { sound: 0, worn: 1, failing: 2, broken: 3 }
    const worsened =
      inspection.previousBand !== undefined &&
      (ORDER[inspection.band] ?? 0) > (ORDER[inspection.previousBand ?? 'sound'] ?? 0)
    const again = inspection.repeat
      ? state.lang === 'fa'
        ? `\n\nاز ساعت ${inspection.lastSeen?.time ?? 'قبل'} تا حالا چیزی عوض نشده؛ همان است که دیدی، و دانستنِ دوباره درست‌ترش نمی‌کند.`
        : `\n\nNothing has changed since ${inspection.lastSeen?.time ?? 'last time'}; it is what you saw, and knowing it again does not make it better.`
      : worsened
        ? state.lang === 'fa'
          ? `\n\nاین همان چیزی نیست که ${inspection.lastSeen?.time ?? 'قبل'} دیدی؛ از آن موقع بدتر شده و تو در این فاصله با آن کار کردی.`
          : `\n\nThis is not what you saw at ${inspection.lastSeen?.time ?? 'last time'}; it has got worse since, and you were using it in between.`
        : ''
    return {
      narration:
        state.lang === 'fa'
          ? `${name} را برمی‌داری؛ فلز سرد است و بوی روغن کهنه می‌دهد. ${finding}${again}\n\n${cost}`
          : `You pick up the ${name}; the metal is cold and smells of old oil. ${finding}\n\n${cost}`,
      delta: {
        scene: { ...tickClock(state.scene.day, state.scene.time, 6) },
        vitals: { stamina: -1 },
        inspections: [{ id: inspection.itemId }],
      },
    }
  }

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
          turn: state.turn,
        })
    return {
      narration: mindVoice(state, lastText)[state.lang],
      delta: { vitals: { mind: -1 }, facts: [insight] },
    }
  }
  // The attempt decides what is being narrated. Falling back to `observe` for
  // every typed action was the bug that made free text read like a card.
  const kind = card?.kind ?? attempt?.kind ?? 'observe'
  // Rotate with the turn so two consecutive turns never repeat a fixture, and
  // keep the seed so a session still replays identically.
  const picked = pickFresh(LINES[kind] ?? LINES.observe, seed + state.turn, recentLines)
  // A conversation is a moment, not a template: the hour it happens at opens it,
  // so two talks in one session never begin the same way.
  const clock = state.scene.time.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit)
  const line: Line =
    kind === 'say'
      ? {
          fa: `حوالی ساعت ${clock} — ${picked.fa}`,
          en: `Around ${state.scene.time} — ${picked.en}`,
        }
      : picked
  const grounding = groundingLine(state, seed + state.turn, recentLines)
  const place = kind === 'move' ? PLACES.alley : state.scene.place

  // The director, not the seed, decides what kind of turn this is.
  const rhythm = analyseRhythm(state)
  const beatLine = pickFresh(BEAT_EVENTS[rhythm.beat], state.turn + seed, recentLines)

  // Standing still is a decision; narrating it as "you reach out and do it" was
  // the worst line the old fallback could produce.
  const waiting = /هیچ کاری|صبر می‌کنم|منتظر|نمی‌کنم|wait|do nothing|sit still/i.test(input)
  const threatStep = rhythm.beat === 'escalation' || rhythm.beat === 'turn' ? 1 : rhythm.beat === 'breather' ? -1 : 0
  const threat = Math.max(0, Math.min(3, state.scene.threat + threatStep)) as 0 | 1 | 2 | 3
  const intent = intentDecision(state, input)

  const drinking = kind === 'use' && /آب|قوطی|canteen|water|drink/i.test(input)
  const treating = kind === 'use' && /بتادین|iodine|زخم|wound/i.test(input)

  if (drinking || treating) {
    return {
      narration:
        state.lang === 'fa'
          ? drinking
            ? `قوطی را باز می‌کنی و یک قلپ می‌نوشی. آب مزهٔ فلز می‌دهد و کم است، و برای اولین بار از دیشب سرت کمی صاف می‌شود.\n\n${beatLine.fa}`
            : `بتادین را روی زخم می‌ریزی. می‌سوزد و بعد بی‌حس می‌شود؛ دستت دیگر آن بوی بد را نمی‌دهد.\n\n${beatLine.fa}`
          : drinking
            ? `You open the canteen and drink. The water tastes of metal and is not much, and for the first time since last night your head clears a little.\n\n${beatLine.en}`
            : `You pour the iodine over the cut. It burns, then goes numb; your hand no longer smells wrong.\n\n${beatLine.en}`,
      delta: {
        ...(drinking ? { vitals: { thirst: -14, stamina: 2 } } : { vitals: { health: 5, mind: 1 } }),
        scene: { ...tickClock(state.scene.day, state.scene.time, 3) },
        ...(intent ?? {}),
      },
    }
  }

  // A trade the character does not have: the prose must not pretend otherwise.
  // Only a *hard* trade refuses this way: firing a rifle at the sky is not
  // structural engineering, and treating it as such made every shot illiterate.
  const untrained = attempt?.modifiers.find((modifier) =>
    /بلد نیستی|no training in/i.test(`${modifier.label.fa} ${modifier.label.en}`),
  )
  const firing = /شلیک|تیر|fire|shoot/i.test(input)
  if (untrained && attempt?.kind !== 'observe' && !firing) {
    // Not knowing a trade reads differently depending on what is in the hands:
    // a wrong sequence, a wrong tool, a wrong body for it.
    const hands = pickFresh(UNSKILLED_LINES, seed + state.turn, recentLines)
    return {
      narration:
        state.lang === 'fa'
          ? `${hands.fa}\n\n${grounding[state.lang]}\n\n${beatLine.fa}`
          : `${hands.en}\n\n${grounding[state.lang]}\n\n${beatLine.en}`,
      delta: {
        scene: { ...tickClock(state.scene.day, state.scene.time, 8) },
        vitals: { stamina: -2, mind: -2 },
        ...(intent ?? {}),
      },
    }
  }

  // Firing is its own act, not "you reach out and do it": the shoulder, the
  // report, the hot casing, and the weapon's actual state deciding how many
  // rounds leave the barrel.
  if (/شلیک|تیر می‌زنم|fire|shoot/i.test(input)) {
    // No catalogue: whatever the player is holding, and whatever state it is in.
    const weapon =
      state.inventory.find((item) => item.category === 'weapon' && input.includes(item.name.fa.slice(0, 4))) ??
      state.inventory.find((item) => item.category === 'weapon')
    const name = weapon ? weapon.name[state.lang] : state.lang === 'fa' ? 'سلاح' : 'weapon'
    const band = wearBand(typeof weapon?.wear === 'number' ? weapon.wear : 0)
    const jammed = band === 'failing' || band === 'broken'
    const fa = jammed
      ? `${name} را به شانه می‌چسبانی و ماشه را می‌کشی. یک شلیک می‌آید — کوتاه، خشک — و بعد گلنگدن تا نیمه برمی‌گردد و همان‌جا می‌ماند. فشنگ بعدی در نمی‌آید و آن‌چه در دست داری، بیشتر از یک بار، فقط وزن است.`
      : `${name} را به شانه می‌چسبانی، نفس را نگه می‌داری و ماشه را می‌کشی. پس‌زمینه‌اش شانه‌ات را عقب می‌اندازد و صدا از دیوارها برمی‌گردد؛ پوکه داغ روی خاکستر می‌افتد.`
    const en = jammed
      ? `You seat the ${name} and pull. One shot — short, dry — and then the part that should come back does not. The next round never feeds, and what you are holding is weight.`
      : `You seat the ${name}, hold your breath, and pull. The recoil shoves your shoulder back and the report comes off the walls; the hot casing lands in the ash.`
    const consecutive = consequences(state, input, attempt)
    const echo = consecutive.ripples.find((ripple) => ripple.kind === 'sound')
    const witness = consecutive.ripples.find((ripple) => ripple.kind === 'witness')
    return {
      narration:
        state.lang === 'fa'
          ? `${fa}${echo ? `\n\n${echo.text.fa}` : ''}${witness ? ` ${witness.text.fa}` : ''}\n\n${beatLine.fa}`
          : `${en}${echo ? `\n\n${echo.text.en}` : ''}${witness ? ` ${witness.text.en}` : ''}\n\n${beatLine.en}`,
      delta: {
        scene: { ...tickClock(state.scene.day, state.scene.time, 4), threat },
        vitals: { stamina: -2, mind: -1 },
        ...(jammed
          ? {
              facts: [
                makeFact({
                  id: `jam-${state.seed}-${state.turn}`,
                  text: {
                    fa: 'گلنگدن ژ۳ تا نیمه برگشت و ماند؛ خشاب دیگر فقط وزن است.',
                    en: 'The G3 bolt came halfway back and stopped; the magazine is now only weight.',
                  },
                  kind: 'fact',
                  salience: 86,
                  pinned: true,
          turn: state.turn,
        }),
              ],
            }
          : {}),
        ...(intent ?? {}),
      },
    }
  }

  const delta: NonNullable<NarratorReply['delta']> = {
    scene: {
      ...tickClock(state.scene.day, state.scene.time, kind === 'move' ? 35 : 12),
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

  // Loot is a consequence of searching, not of the turn counter. The old rule
  // handed out a rubber strap on every third hash — after a conversation, in a
  // bare room — which reads like a shop, not a city. A place now yields its strap
  // once, and only to a hand that went looking.
  const searching = /می‌گردم|جست‌وجو|لای|زیر|می‌کاوم|باز می‌کنم|می‌گردانم|search|look under|rummage|pry|dig|check under/i.test(input)
  const straps = state.inventory.filter((item) => item.id.startsWith(`scrap-${placeKey(state)}`)).length
  if (kind === 'do' && searching && straps < 1 && state.inventory.length < 12) {
    delta.addItems = [
      {
        id: `scrap-${placeKey(state)}`,
        name: { fa: 'تسمهٔ لاستیکی', en: 'Rubber strap' },
        qty: 1,
        category: 'misc',
        wear: 40,
        note: {
          fa: 'از میان آوار همین‌جا بیرون کشیدی؛ به کار می‌آید، نمی‌دانی کجا.',
          en: 'Pulled it out of the rubble right here. It will be useful somewhere.',
        },
      },
    ]
  }

  // The water thread re-arms when the body asks for it — thirst over 65 and
  // nothing to drink in the bag — not because a modulo said so.
  const water = state.inventory.some((item) => /water|آب/i.test(`${item.id} ${item.name.fa}`))
  const waterOpen = state.missions.some(
    (mission) => mission.id === 'water' && (mission.status === 'active' || mission.status === 'open'),
  )
  if (!waterOpen && !water && state.player.vitals.thirst >= 65) {
    delta.missions = [{ id: 'water', urgency: 3, status: 'active' }]
  }

  // The drag marks belong to the street, so they only appear when the player is
  // actually out in it — and they are recorded once per place, not once per hash.
  const dragId = `drag-${placeKey(state)}`
  if (
    kind === 'move' &&
    !state.facts.some((fact) => fact.id === dragId && fact.status === 'open') &&
    state.facts.length < 80
  ) {
    delta.facts = [
      makeFact({
        id: dragId,
        text: {
          fa: 'روی آسفالت، جای کشیدن چیزی سنگین است؛ به سمت مخزن شرقی می‌رود، نه از آن.',
          en: 'Drag marks in the asphalt: something heavy went toward the east reservoir, not away from it.',
        },
        kind: 'clue',
        salience: 68,
        ...(state.missions[0]?.id ? { links: [state.missions[0].id] } : []),
        turn: state.turn,
      }),
    ]
  }

  // Discovery: the player pointed at something undefined, so the fallback builds
  // it — concretely, and recorded in the ledger in the same turn.
  // Discovery answers an act of attention, not an act of force: a gunshot turn
  // must be about the shot and its echo, not about inventing a bystander.
  const attentive = /نگاه|می‌بینم|نزدیک|سراغ|می‌روم|به سمت|ایستاده|نشسته|look|approach|walk toward/i.test(input)
  const unknown = sourceOf(input) === 'quiet' && attentive ? unknownReferences(state, input) : []
  if (unknown.length) {
    // Respect the noun the player used: «آن مرد» must not be answered with a
    // woman holding a bundle.
    const noun = unknown[0]!
    const feminine = /زن|دختر|مادر|woman|girl|mother/i.test(noun)
    const masculine = /مرد|پسر|پدر|man|boy|father/i.test(noun)
    const bank = feminine
      ? UNKNOWN_BUILDS.filter((_, index) => index === 1)
      : masculine
        ? UNKNOWN_BUILDS.filter((_, index) => index !== 1)
        : UNKNOWN_BUILDS
    const built = pick(bank, fnv1a(noun))
    const anchor =
      state.characters.find((character) => character.presence === 'present')?.id ??
      state.missions.find((mission) => mission.status === 'open' || mission.status === 'active')?.id
    const stranger = {
      id: `stranger-${state.seed}-${state.turn}`,
      // The player has met them, not been introduced: the directory shows a
      // placeholder until a name is earned.
      name: { fa: 'ناشناس', en: 'Unnamed' },
      nameKnown: false,
      role: { fa: built.fa, en: built.en },
      speech: { fa: 'کم‌حرف؛ جواب را با کار می‌دهد، نه با جمله.', en: 'Sparse. Answers with a movement, not a sentence.' },
      drives: {
        want: { fa: 'بفهمد تو چرا هنوز این‌جایی.', en: 'To work out why you are still here.' },
        fear: { fa: 'اینکه اسمش جایی برود که نباید.', en: 'That their name reaches somewhere it should not.' },
      },
      agenda: {
        id: `stranger-agenda-${state.seed}-${state.turn}`,
        title: { fa: 'شناختنِ تو', en: 'Working you out' },
        progress: 12,
        onComplete: {
          fa: 'ناشناس تصمیم می‌گیرد به کسی دربارهٔ تو چیزی بگوید.',
          en: 'The stranger decides to tell someone about you.',
        },
      },
      presence: 'present' as const,
      proximity: 'here' as const,
      pull: 30,
    }
    return {
      narration:
        state.lang === 'fa'
          ? `${built.fa}\n\nاسمش را نمی‌دانی و همین کافی است که بفهمی از تو نمی‌ترسد.\n\n${beatLine.fa}`
          : `${built.en}\n\nYou do not have their name, and that is enough to know they are not afraid of you.\n\n${beatLine.en}`,
      delta: {
        scene: { ...tickClock(state.scene.day, state.scene.time, 5) },
        addCharacters: [stranger],
        facts: [
          makeFact({
            id: `seen-${state.seed}-${state.turn}`,
            text: { fa: `«${unknown[0]}» که دیدی: ${built.fa}`, en: `The ${unknown[0]} you saw: ${built.en}` },
            kind: 'clue',
            salience: 72,
            ...(anchor ? { links: [anchor] } : {}),
          turn: state.turn,
        }),
        ],
        ...(intent ?? {}),
      },
    }
  }

  if (waiting) {
    const WAIT_LINES: ReadonlyArray<Line> = [
      {
        fa: 'کاری نمی‌کنی و همین سخت‌ترین کار است. جایی می‌نشینی که دیوار پشتت باشد و منتظر می‌مانی؛ بدنت آرام می‌گیرد و سرت شروع می‌کند به شمردن چیزهایی که نمی‌خواهی بشماری.',
        en: 'You do nothing, and that is the hardest thing available. You sit where the wall covers your back and wait; your body settles and your head starts counting things you would rather not count.',
      },
      {
        fa: 'پشت دیوار می‌نشینی و به ساعت نگاه نمی‌کنی. صدای شهر عوض می‌شود: اول باد، بعد یک موتور که دور می‌شود، بعد هیچ‌چیز. انتظار، خودش یک کار است و بدنت بابتش صورت‌حساب می‌فرستد.',
        en: 'You sit behind the wall and stop checking the time. The city changes its sound: wind first, then an engine going away, then nothing. Waiting is work, and your body sends the bill.',
      },
      {
        fa: 'تکان نمی‌خوری. خاکستری که روی شانه‌ات نشسته، همان‌جا می‌ماند؛ اگر کسی از این‌جا بگذرد، جای نشستنت را می‌بیند و می‌داند کسی عجله نداشته.',
        en: 'You do not move. The ash on your shoulder stays where it is; if anyone passes, they will see where you sat and know that someone here was in no hurry.',
      },
    ]
    const waitLine = pickFresh(WAIT_LINES, state.turn + seed, recentLines)
    return {
      narration:
        state.lang === 'fa'
          ? `${waitLine.fa}\n\n${beatLine.fa}`
          : `${waitLine.en}\n\n${beatLine.en}`,
      delta: {
        vitals: { stamina: 4, mind: -1, hunger: 1 },
        scene: { ...tickClock(state.scene.day, state.scene.time, 20) },
        ...(intent ?? {}),
      },
    }
  }

  // Speaking to someone who is not in the room is its own kind of silence — and
  // it should not sound the same twice.
  if (kind === 'say' && attempt?.modifiers.some((modifier) => modifier.label.en.includes('not here'))) {
    const absent = pickFresh(ABSENT_LINES, seed + state.turn, recentLines)
    return {
      narration: state.lang === 'fa' ? `${absent.fa}\n\n${beatLine.fa}` : `${absent.en}\n\n${beatLine.en}`,
      delta: { scene: {}, ...(intent ?? {}) },
    }
  }

  // A verdict is not decoration: when the attempt failed, the fixture says so.
  if (attempt && attempt.outcome === 'failure') {
    const failed = pickFresh(FAIL_LINES[kind] ?? FAIL_LINES.do, seed + state.turn, recentLines)
    return {
      narration: `${failed[state.lang]}\n\n${beatLine[state.lang]}`,
      // Cost is charged once, by the turn, not here: narrating a failure must not
      // double the bill.
      delta: {
        scene: { ...(kind === 'move' ? { place } : {}) },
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

  // The beat asks for something new; the fallback has to supply it *and* record
  // it, exactly as the model is instructed to. An unrecorded invention would be
  // a lie the ledger cannot catch.
  if (rhythm.beat === 'revelation' || rhythm.beat === 'turn') {
    const anchor =
      state.characters.find((character) => character.presence === 'present')?.id ??
      state.missions.find((mission) => mission.status === 'open' || mission.status === 'active')?.id
    const invented = inventFromWorld(state, seed)
    delta.facts = [
      makeFact({
        id: `invent-${state.seed}-${state.turn}`,
        text: invented,
        kind: rhythm.beat === 'turn' ? 'fact' : 'clue',
        salience: rhythm.beat === 'turn' ? 78 : 62,
        ...(anchor ? { links: [anchor] } : {}),
          turn: state.turn,
        }),
    ]
    return {
      narration: `${line[state.lang]}${partial}\n\n${grounding[state.lang]}\n\n${beatLine[state.lang]}\n\n${invented[state.lang]}`,
      delta,
    }
  }

  // Whatever the world just heard, the fallback says it out loud. Without this
  // the offline narrator answered the player's intention and never the world's
  // reaction — which is the difference between a game and a wish.
  const echo = consequences(state, input, attempt).ripples.find((ripple) => ripple.kind === 'sound')
  const echoLine = echo ? `\n\n${echo.text[state.lang]}` : ''
  const witness = consequences(state, input, attempt).ripples.find(
    (ripple) => ripple.kind === 'witness',
  )
  const witnessLine = witness ? ` ${witness.text[state.lang]}` : ''

  return {
    narration: `${line[state.lang]}${partial}${echoLine}${witnessLine}\n\n${grounding[state.lang]}\n\n${beatLine[state.lang]}`,
    delta,
  }
}


