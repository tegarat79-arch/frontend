/**
 * Competence.
 *
 * The origin form says who the player was; this module decides what that means
 * they can *do*. An engineer can read a load path; a farmer cannot, no matter how
 * brave they are. The gate is not a mood — it is a modifier in the adjudicator
 * that makes a professional attempt almost hopeless without the training, and
 * that gives a trained hand a real edge.
 *
 * Two rules keep it honest:
 *
 * 1. **Training comes from somewhere.** Every skill carries the evidence that
 *    produced it: the origin form, or a turn where the player actually practised
 *    (and suffered the cost of practising).
 * 2. **Practice is visible.** Progress accumulates only from attempts made in the
 *    scene, so a skill cannot level up off-screen or by wishing.
 */

import { resolveLoc } from './loc.ts'
import type { Attempt } from './resolve.ts'
import type { GameState, Lang, Loc, Skill } from './types.ts'

export type Domain = 'technical' | 'medical' | 'combat' | 'mechanical' | 'social' | 'survival'

const DOMAIN_NAME: Record<Domain, Loc> = {
  technical: { fa: 'کار فنی و سازه', en: 'Technical and structural work' },
  medical: { fa: 'درمان و زخم', en: 'Medicine and wounds' },
  combat: { fa: 'کار با سلاح', en: 'Weapons' },
  mechanical: { fa: 'مکانیک و موتور', en: 'Mechanics and engines' },
  social: { fa: 'حرف زدن و خواندن آدم‌ها', en: 'Talking, and reading people' },
  survival: { fa: 'زنده ماندن در شهر', en: 'Surviving the city' },
}

/** Words that reveal a person's trade in their own description. */
const ORIGIN_TRADES: Array<{ domain: Domain; level: number; pattern: RegExp }> = [
  { domain: 'technical', level: 3, pattern: /مهندس|سازه|ساختمان|پل|جوشکار|برق‌کار|engineer|structural|welder|electrician/i },
  { domain: 'technical', level: 2, pattern: /بنّا|بنا|کارگر فنی|سیم‌کش|builder|construction|wiring/i },
  { domain: 'medical', level: 3, pattern: /پرستار|پزشک|بهیار|امدادگر|nurse|doctor|medic|paramedic/i },
  { domain: 'combat', level: 3, pattern: /سرباز|نظامی|ارتش|پاسدار|تک‌تیرانداز|soldier|army|sniper|veteran/i },
  { domain: 'mechanical', level: 3, pattern: /مکانیک|تعمیرکار|راننده|ماشین|mechanic|engine|driver/i },
  { domain: 'social', level: 2, pattern: /معلم|روزنامه‌نگار|مذاکره|وکیل|فروشنده|teacher|journalist|negotiator|lawyer|sales/i },
  { domain: 'survival', level: 2, pattern: /شکارچی|کوهنورد|دیده‌بان|کویر|hunter|scout|climber|outdoors/i },
]

/** Jobs that an untrained person genuinely cannot do, however brave they are. */
const TASKS: Array<{ domain: Domain; hard: boolean; pattern: RegExp }> = [
  {
    domain: 'technical',
    hard: true,
    // A real sentence from a played session: «ستون‌های سقف را حساب می‌کنم…».
    pattern: /سازه|بار سقف|بارِ سقف|ستون|تیرِ|تیر سقف|پل|فونداسیون|محاسبه|حساب می‌کنم|وزن سقف|load|girder|column|beam|scaffold|structural/i,
  },
  { domain: 'technical', hard: false, pattern: /سیم‌کشی|برق|لوله|جوش|wiring|solder|pipe|weld/i },
  { domain: 'medical', hard: true, pattern: /جراحی|عمل باز|بخیهٔ عمیق|رگ|surgery|deep stitch|artery|tourniquet/i },
  { domain: 'medical', hard: false, pattern: /بخیه|پانسمان|زخم|stitch|bandage|dress the wound/i },
  { domain: 'mechanical', hard: true, pattern: /موتور|گیربکس|دیزل|ژنراتور|engine|gearbox|diesel|generator/i },
  { domain: 'combat', hard: false, pattern: /شلیک|تیر|اختراع|fire|shoot|trigger/i },
  { domain: 'technical', hard: true, pattern: /خنثی|بمب|باروت|فیوز|defuse|bomb|explosive|fuse/i },
  { domain: 'social', hard: false, pattern: /مذاکره|راضی کن|قرارداد|negotiat|persuade|deal with/i },
]

export const STARTING_SKILLS: Skill[] = [
  {
    id: 'survival',
    name: DOMAIN_NAME.survival,
    level: 1,
    practice: 0,
    evidence: {
      fa: 'هر کسی که این‌جا مانده، این‌قدر را بلد است.',
      en: 'Anyone still here has learned this much.',
    },
  },
  {
    id: 'combat',
    name: DOMAIN_NAME.combat,
    level: 1,
    practice: 0,
    evidence: {
      fa: 'یک شب در این شهر مانده‌ای؛ ماشه را کشیده‌ای، ولی کسی یادت نداده.',
      en: 'You have survived a night here: you have pulled a trigger, but nobody taught you.',
    },
  },
]

/** Read the origin form for a trade, and turn it into levels. */
export function skillsFromOrigin(text: string, lang: Lang): Skill[] {
  const found: Skill[] = []
  for (const trade of ORIGIN_TRADES) {
    if (!trade.pattern.test(text)) continue
    if (found.some((skill) => skill.name.fa === DOMAIN_NAME[trade.domain].fa)) continue
    found.push({
      id: trade.domain,
      name: DOMAIN_NAME[trade.domain],
      level: trade.level,
      practice: 0,
      evidence:
        lang === 'fa'
          ? { fa: 'خودت گفتی: پیشه‌ات همین بوده.', en: 'You said so yourself, in your own words.' }
          : { fa: 'خودت گفتی: پیشه‌ات همین بوده.', en: 'You said so yourself, in your own words.' },
    })
  }
  return found
}

/** Merge two skill lists, keeping the higher level and the better evidence. */
export function mergeSkills(base: Skill[], extra: Skill[]): Skill[] {
  const merged = [...base]
  for (const skill of extra) {
    const existing = merged.find((entry) => entry.id === skill.id)
    if (!existing) merged.push(skill)
    else if (skill.level > existing.level) Object.assign(existing, skill)
  }
  return merged
}

export function levelOf(state: GameState, domain: Domain): number {
  return state.player.skills.find((skill) => skill.id === domain)?.level ?? 0
}

export interface TaskReading {
  domain: Domain
  hard: boolean
  level: number
  /** The line the adjudicator adds, in both languages. */
  note: Loc
  delta: number
  /** True when the attempt should be effectively refused, not rolled. */
  refusal: boolean
}

/** Which trade does this sentence require, and does the character have it? */
export function readTask(state: GameState, input: string): TaskReading | undefined {
  const task = TASKS.find((entry) => entry.pattern.test(input))
  if (!task) return undefined
  const level = levelOf(state, task.domain)
  const subject = DOMAIN_NAME[task.domain]

  if (level <= 0) {
    return {
      domain: task.domain,
      hard: task.hard,
      level,
      delta: task.hard ? -0.42 : -0.2,
      refusal: task.hard,
      note: {
        fa: task.hard
          ? `${resolveLoc(subject, 'fa')} را بلد نیستی؛ دستِ آماتور این کار را خراب می‌کند`
          : `${resolveLoc(subject, 'fa')} را تمرین نکرده‌ای`,
        en: task.hard
          ? `you have no training in ${resolveLoc(subject, 'en').toLowerCase()}; an amateur hand ruins this`
          : `you have never trained in ${resolveLoc(subject, 'en').toLowerCase()}`,
      },
    }
  }

  if (level === 1) {
    return {
      domain: task.domain,
      hard: task.hard,
      level,
      delta: task.hard ? -0.2 : -0.08,
      refusal: false,
      note: {
        fa: `${resolveLoc(subject, 'fa')} را تازه‌کاری؛ دستت می‌لرزد`,
        en: `you are a beginner at ${resolveLoc(subject, 'en').toLowerCase()}; your hands hesitate`,
      },
    }
  }

  if (level >= 3) {
    return {
      domain: task.domain,
      hard: task.hard,
      level,
      delta: 0.12,
      refusal: false,
      note: {
        fa: `${resolveLoc(subject, 'fa')} کارِ خودت است`,
        en: `${resolveLoc(subject, 'en')} is your trade`,
      },
    }
  }

  return {
    domain: task.domain,
    hard: task.hard,
    level,
    delta: 0.03,
    refusal: false,
    note: {
      fa: `${resolveLoc(subject, 'fa')} را کمی می‌دانی`,
      en: `you know a little of ${resolveLoc(subject, 'en').toLowerCase()}`,
    },
  }
}

/**
 * Practice is the only way a level moves. A completed professional attempt on
 * screen is training; a failed one is still a lesson, but a cheaper one.
 */
export function practise(state: GameState, input: string, attempt?: Attempt): Skill[] {
  const task = readTask(state, input)
  if (!task || !attempt) return state.player.skills
  const gain = attempt.outcome === 'success' ? 22 : attempt.outcome === 'partial' ? 14 : 8

  return state.player.skills.map((skill) => {
    if (skill.id !== task.domain) return skill
    const practice = skill.practice + gain
    if (practice >= 100 && skill.level < 5) {
      return {
        ...skill,
        level: skill.level + 1,
        practice: practice - 100,
        evidence: {
          fa: `در صحنه تمرین کردی؛ دیگر تازه‌کار نیستی (${resolveLoc(task.domain === 'technical' ? DOMAIN_NAME.technical : DOMAIN_NAME[task.domain], 'fa')}).`,
          en: `You practised it in the field; you are no longer a beginner.`,
        },
      }
    }
    return { ...skill, practice: Math.min(99, practice) }
  })
}

/** The prompt section: what these hands can and cannot do. */
export function skillsDigest(state: GameState, lang: Lang): string {
  if (!state.player.skills.length) return ''
  const rows = state.player.skills.map(
    (skill) =>
      `- ${skill.id}: level ${skill.level}/5 (${resolveLoc(skill.name, lang)}) — ${resolveLoc(skill.evidence, lang)}`,
  )
  return `COMPETENCE — what these hands have actually been trained to do
${rows.join('\n')}
- level 0 means an ordinary person with no training. A professional job (structural work, surgery, engines, explosives, defusing) is not attempted by an untrained hand: if the player tries, the failure is specific and physical — the wrong tool, the wrong order, the thing that gives way — and the world offers the amateur road instead (fetch someone, brace it, guess and run).
- skills move only when the player practises them in a scene. Do not award a level for clever talk or for a single success; do not let them do a master's work at level 1.
- the origin form is the starting point, not a wish list: a past that claims a trade is a trade; anything else is not.`
}
