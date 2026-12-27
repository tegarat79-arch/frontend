/**
 * Competence: what these hands can do, and what they have actually been taught.
 *
 * The scale is 0–20 (see `traits.ts`). Two rules keep it honest:
 *
 * 1. **Training comes from somewhere.** Every figure carries the evidence that
 *    produced it: the origin form, or a turn where the player practised and paid
 *    for practising.
 * 2. **A figure is not a licence.** Untrained professional work (structural
 *    loads, surgery, engines, explosives) is refused by the adjudicator, not
 *    rolled; the figure only decides how good a trained hand is.
 *
 * Growth is a side effect of activity, not a menu: an hour of hauling raises
 * strength and endurance, an argument raises nerve and persuasion, a lie raises
 * deception. `practise` moves every trait the sentence touched, which is why a
 * cook ends up stronger than a talker without anyone choosing that.
 */

import { resolveLoc } from './loc.ts'
import type { Attempt } from './resolve.ts'
import { BAND_WORD, MAX_LEVEL, TRAITS, bandOf, traitById, traitName, trainedBy } from './traits.ts'
import type { GameState, Lang, Loc, Skill } from './types.ts'

export type Domain = string

/** Baseline: everyone still alive in this city has learned these. */
const BASELINE: Array<{ id: string; level: number; evidence: Loc }> = [
  {
    id: 'survival',
    level: 5,
    evidence: { fa: 'هر کسی که این‌جا مانده، این‌قدر را بلد است.', en: 'Anyone still here has learned this much.' },
  },
  {
    id: 'endurance',
    level: 4,
    evidence: { fa: 'دو زمستان را با یک پتو گذرانده‌ای.', en: 'You have spent two winters under one blanket.' },
  },
  {
    id: 'strength',
    level: 3,
    evidence: { fa: 'هر چیزی که داری، خودت حمل کرده‌ای.', en: 'Everything you own, you carried yourself.' },
  },
  {
    id: 'scavenging',
    level: 3,
    evidence: { fa: 'چیزهایت از جایی آمده‌اند که کسی نگاه نمی‌کند.', en: 'Your things came from places nobody looks at.' },
  },
  {
    id: 'nerve',
    level: 3,
    evidence: { fa: 'یک شب در این شهر مانده‌ای و صبح هنوز اینجایی.', en: 'You stayed one night here and were still here in the morning.' },
  },
  {
    id: 'stealth',
    level: 2,
    evidence: { fa: 'یاد گرفته‌ای وقتی چیزی می‌خواهی، صدایش را درنیاوری.', en: 'You learned not to make a sound when you want something.' },
  },
  {
    id: 'reading',
    level: 2,
    evidence: { fa: 'چهره‌ها را می‌خوانی، چون به قیمتت تمام شده.', en: 'You read faces, because not doing so has cost you.' },
  },
]

function skill(id: string, level: number, evidence: Loc): Skill {
  return {
    id,
    name: traitById(id)?.name ?? { fa: id, en: id },
    level: Math.max(0, Math.min(MAX_LEVEL, Math.round(level))),
    practice: 0,
    evidence,
  }
}

export const STARTING_SKILLS: Skill[] = BASELINE.map((entry) => skill(entry.id, entry.level, entry.evidence))

/** Trades named in the origin form, and what that history makes possible. */
const ORIGIN_TRADES: Array<{ pattern: RegExp; grants: Array<{ id: string; level: number }> }> = [
  { pattern: /مهندس|سازه|ساختمان|پل|جوشکار|engineer|structural|welder/i, grants: [{ id: 'technical', level: 13 }, { id: 'mechanical', level: 7 }] },
  { pattern: /برق‌کار|سیم‌کش|electrician|wiring/i, grants: [{ id: 'electrical', level: 12 }, { id: 'technical', level: 6 }] },
  { pattern: /بنّا|بنا|builder|mason/i, grants: [{ id: 'technical', level: 9 }, { id: 'strength', level: 9 }, { id: 'endurance', level: 7 }] },
  { pattern: /پرستار|پزشک|بهیار|امدادگر|nurse|doctor|medic|paramedic/i, grants: [{ id: 'medical', level: 13 }, { id: 'reading', level: 8 }] },
  { pattern: /سرباز|نظامی|ارتش|پاسدار|تک‌تیرانداز|soldier|army|sniper|veteran/i, grants: [{ id: 'shooting', level: 12 }, { id: 'melee', level: 9 }, { id: 'endurance', level: 9 }] },
  { pattern: /مکانیک|تعمیرکار|mechanic|engine/i, grants: [{ id: 'mechanical', level: 12 }, { id: 'electrical', level: 6 }] },
  { pattern: /راننده|driver|truck/i, grants: [{ id: 'mechanical', level: 8 }, { id: 'navigation', level: 9 }] },
  { pattern: /آشپز|نانوا|cook|baker|chef/i, grants: [{ id: 'cooking', level: 13 }, { id: 'endurance', level: 6 }] },
  { pattern: /معلم|روزنامه‌نگار|مذاکره|وکیل|فروشنده|teacher|journalist|negotiator|lawyer|sales/i, grants: [{ id: 'persuasion', level: 9 }, { id: 'reading', level: 9 }, { id: 'nerve', level: 7 }] },
  { pattern: /شکارچی|کوهنورد|دیده‌بان|کویر|hunter|scout|climber|outdoors/i, grants: [{ id: 'shooting', level: 8 }, { id: 'survival', level: 11 }, { id: 'stealth', level: 8 }, { id: 'navigation', level: 9 }] },
  { pattern: /کارگر|کارگری|laborer|labourer|factory/i, grants: [{ id: 'strength', level: 10 }, { id: 'endurance', level: 9 }] },
  { pattern: /دلال|کلاهبردار|con|thief|smuggler|قاچاق/i, grants: [{ id: 'deception', level: 11 }, { id: 'persuasion', level: 8 }, { id: 'reading', level: 8 }] },
  { pattern: /کشاورز|گندم|کشاورزی|farmer|farm/i, grants: [{ id: 'survival', level: 9 }, { id: 'endurance', level: 8 }, { id: 'strength', level: 7 }] },
]

/** Read the origin form for a trade, and turn it into figures with evidence. */
export function skillsFromOrigin(text: string, _lang: Lang = 'fa'): Skill[] {
  const found: Skill[] = []
  for (const trade of ORIGIN_TRADES) {
    if (!trade.pattern.test(text)) continue
    for (const grant of trade.grants) {
      if (found.some((entry) => entry.id === grant.id)) continue
      found.push(
        skill(grant.id, grant.level, {
          fa: 'خودت گفتی: پیشه‌ات همین بوده.',
          en: 'You said so yourself, in your own words.',
        }),
      )
    }
  }
  return found
}

/** Merge two lists, keeping the higher figure and the better evidence. */
export function mergeSkills(base: Skill[], extra: Skill[]): Skill[] {
  // Never mutate: the caller's array may be the seed's own.
  const merged = base.map((entry) => ({ ...entry }))
  for (const incoming of extra) {
    const at = merged.findIndex((entry) => entry.id === incoming.id)
    if (at < 0) merged.push({ ...incoming })
    else if (incoming.level > merged[at]!.level) merged[at] = { ...incoming }
  }
  return merged
}

export function levelOf(state: GameState, domain: Domain): number {
  return state.player.skills.find((entry) => entry.id === domain)?.level ?? 0
}

/** Jobs that an untrained person genuinely cannot do, however brave they are. */
const TASKS: Array<{ domain: string; hard: boolean; pattern: RegExp }> = [
  {
    domain: 'technical',
    hard: true,
    pattern: /سازه|بار سقف|بارِ سقف|ستون|تیرِ|تیر سقف|پل|فونداسیون|محاسبه|حساب می‌کنم|وزن سقف|load|girder|column|beam|scaffold|structural/i,
  },
  { domain: 'technical', hard: false, pattern: /سیم‌کشی|لوله|جوش|pipe|weld/i },
  { domain: 'electrical', hard: true, pattern: /تابلو|ولتاژ بالا|شبکهٔ برق|high voltage|switchboard|mains/i },
  { domain: 'electrical', hard: false, pattern: /سیم|فیوز|باتری|مدار|wire|fuse|circuit|battery|voltage/i },
  { domain: 'medical', hard: true, pattern: /جراحی|عمل باز|بخیهٔ عمیق|رگ|surgery|deep stitch|artery|tourniquet/i },
  { domain: 'medical', hard: false, pattern: /بخیه|پانسمان|زخم|stitch|bandage|dress the wound/i },
  { domain: 'mechanical', hard: true, pattern: /موتور|گیربکس|دیزل|ژنراتور|engine|gearbox|diesel|generator/i },
  { domain: 'shooting', hard: true, pattern: /تک‌تیر|سیصد متر|پانصد متر|sniper|three hundred metres|500 m/i },
  { domain: 'shooting', hard: false, pattern: /شلیک|ماشه|نشانه|خشاب|تیراندازی|fire a|shoot|trigger|aim|magazine/i },
  { domain: 'melee', hard: false, pattern: /مشت|چاقو|گلاویز|کشمکش|پنجه|punch|knife|grapple|wrestle|choke/i },
  { domain: 'technical', hard: true, pattern: /خنثی|بمب|باروت|فیوز|defuse|bomb|explosive|fuse/i },
  { domain: 'persuasion', hard: false, pattern: /مذاکره|راضی کن|قرارداد|negotiat|persuade|deal with/i },
  { domain: 'cooking', hard: false, pattern: /آشپزی|می‌پزم|دیگ|قابلمه|cook|boil|stew/i },
]

/** Compatibility: the old resolver asked for `combat`; weapons are `shooting` now. */
function domainAlias(domain: string): string {
  return domain === 'combat' ? 'shooting' : domain
}

export interface TaskReading {
  domain: string
  hard: boolean
  level: number
  /** The line the adjudicator adds, in both languages. */
  note: Loc
  delta: number
  /** True when the attempt should be effectively refused, not rolled. */
  refusal: boolean
}

/** Which trait does this sentence require, and does the character have it? */
export function readTask(state: GameState, input: string): TaskReading | undefined {
  const task = TASKS.find((entry) => entry.pattern.test(input))
  if (!task) return undefined
  const domain = domainAlias(task.domain)
  const level = levelOf(state, domain)
  const subject = traitName(domain, state.lang)

  const say = (delta: number, refusal: boolean, fa: string, en: string): TaskReading => ({
    domain,
    hard: task.hard,
    level,
    delta,
    refusal,
    note: { fa, en },
  })

  if (level <= 0) {
    return task.hard
      ? say(
          -0.42,
          true,
          `${subject} را بلد نیستی؛ دستِ آماتور این کار را خراب می‌کند`,
          `you have no training in ${subject.toLowerCase()}; an amateur hand ruins this`,
        )
      : say(-0.2, false, `${subject} را تمرین نکرده‌ای`, `you have never trained in ${subject.toLowerCase()}`)
  }
  if (level <= 4) {
    return task.hard
      ? say(-0.2, false, `${subject} را تازه‌کاری؛ دستت می‌لرزد`, `you are a beginner at ${subject.toLowerCase()}; your hands hesitate`)
      : say(-0.08, false, `${subject} را تازه‌کاری`, `you are new to ${subject.toLowerCase()}`)
  }
  if (level <= 9) {
    return say(0.02, false, `${subject} را کمی می‌دانی`, `you know a little of ${subject.toLowerCase()}`)
  }
  if (level <= 16) {
    return say(0.1, false, `${subject} کارِ خودت است`, `${subject} is your trade`)
  }
  return say(0.15, false, `${subject} برای تو مثل نفس کشیدن است`, `${subject} is like breathing for you`)
}

/**
 * Practice is the only way a figure moves, and practice is a side effect of the
 * sentence, not a choice: everything the input actually exercised grows.
 */
export function practise(state: GameState, input: string, attempt?: Attempt): Skill[] {
  if (!attempt) return state.player.skills
  const touched = trainedBy(input)
  const task = readTask(state, input)
  if (!touched.length && !task) return state.player.skills

  // Practice is cheap at the start and expensive later: the first week of hauling
  // teaches a great deal, the hundredth day teaches almost nothing. Without this
  // a long session turns a labourer into a professional in one afternoon.
  const base = attempt.outcome === 'success' ? 5 : attempt.outcome === 'partial' ? 3 : 1
  const domain = task ? domainAlias(task.domain) : undefined
  const gains = new Map<string, number>()
  for (const entry of touched) gains.set(entry.id, base)
  // The job the sentence was *about* matters more than the verbs around it.
  if (domain) gains.set(domain, (gains.get(domain) ?? 0) + (attempt.outcome === 'failure' ? 1 : 2))

  const skills = [...state.player.skills]
  for (const [id, gain] of gains) {
    const at = skills.findIndex((entry) => entry.id === id)
    const current =
      at >= 0
        ? skills[at]!
        : {
            id,
            name: traitById(id)?.name ?? { fa: id, en: id },
            level: 0,
            practice: 0,
            evidence: { fa: 'در صحنه یاد گرفتی.', en: 'You learned it in the scene.' } as Loc,
          }
    if (current.level >= MAX_LEVEL) continue
    // Diminishing returns, by the figure itself: 100% at level 0, 20% at level 20.
    const scale = Math.max(0.2, 1 - current.level / 25)
    const earned = Math.max(1, Math.round(gain * scale))
    const practice = current.practice + earned
    const levelled = practice >= 100
    const nextSkill: Skill = levelled
      ? {
          ...current,
          level: Math.min(MAX_LEVEL, current.level + 1),
          practice: practice - 100,
          evidence: {
            fa: `در صحنه تمرین کردی؛ حالا ${resolveLoc(traitById(id)?.name ?? current.name, 'fa')} را بهتر می‌فهمی.`,
            en: `You practised it in the scene; you understand ${resolveLoc(traitById(id)?.name ?? current.name, 'en').toLowerCase()} better now.`,
          },
        }
      : { ...current, practice: Math.min(99, practice) }
    if (at >= 0) skills[at] = nextSkill
    else skills.push(nextSkill)
  }
  return skills
}

/**
 * The prompt view. The narrator gets the figure *and* the word, so a scene can
 * say «ماهری» without the player ever seeing a number.
 */
export function skillsDigest(state: GameState, lang: Lang): string {
  const known = state.player.skills
    .filter((entry) => entry.level > 0 || entry.practice > 0)
    .sort((a, b) => b.level - a.level)
  if (!known.length) return ''
  const rows = known.map((entry) => {
    const band = BAND_WORD[bandOf(entry.level)][lang]
    const gloss = traitById(entry.id)?.gloss
    return `- ${entry.id}: ${entry.level}/20 (${band}${gloss ? ` — ${resolveLoc(gloss, lang)}` : ''}) · ${resolveLoc(entry.name, lang)} — ${resolveLoc(entry.evidence, lang)}`
  })
  const untrained = TRAITS.filter((entry) => !known.some((skill) => skill.id === entry.id)).map(
    (entry) => resolveLoc(entry.name, lang),
  )
  return `COMPETENCE — what these hands have actually been trained to do (0–20, player sees the words only)
${rows.join('\n')}
- not trained at all: ${untrained.length ? untrained.join(' · ') : 'none — every one of the eighteen has been touched'}
- the words are the player's view: say «ماهر»/«تازه‌کار», never a number.
- a figure is not a licence: structural loads, surgery, engines, explosives and long-range shooting are not attempted by an untrained hand. If the player tries, the failure is specific and physical — the wrong tool, the wrong order, the thing that gives way — and the world offers the amateur road (fetch someone, brace it, guess and run).
- figures move only through play, and they move as a *side effect*: hauling raises strength and endurance and leaves the back sore; talking raises nerve; lying raises deception; a night awake raises endurance and costs mind. Narrate the effect on the body and the manner, not just the task.`
}
