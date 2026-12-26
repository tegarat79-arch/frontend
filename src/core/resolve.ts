/**
 * The adjudicator.
 *
 * The player does not select from a menu; they type what they want to do, and
 * the world decides whether it works. This module is that decision, made
 * honestly and in the open:
 *
 *   intent → classification → odds (from the body, the bag, the ground, the
 *   people) → a deterministic roll → success / success-at-a-cost / failure
 *
 * Nothing here is random in the "shrug" sense: the roll is derived from
 * `seed:turn:input`, so a session replays identically, and the whole assessment
 * is handed to the narrator as a CHECK it is not allowed to overturn. The
 * narrator writes *how* it happened; this module decides *whether*.
 */

import { draw } from './hash.ts'
import { inspectionTarget, wearBand } from './kit.ts'
import { readTask } from './skills.ts'
import { resolveLoc } from './loc.ts'
import { isSpent } from './missions.ts'
import type { ActionCard, GameState, Loc, Vitals } from './types.ts'

export type AttemptKind = ActionCard['kind']

/** How hard the thing being attempted is, before the roll. */
export type Band = 'sure' | 'likely' | 'risky' | 'desperate'

export type Outcome = 'success' | 'partial' | 'failure'

export interface Modifier {
  label: Loc
  /** Added to the base odds; negative makes failure more likely. */
  delta: number
}

export interface Attempt {
  input: string
  kind: AttemptKind
  band: Band
  /** Probability of full success, 0..1, after modifiers. */
  odds: number
  /** Deterministic 0..1 draw. */
  roll: number
  outcome: Outcome
  /** odds − roll: how close it was. */
  margin: number
  modifiers: Modifier[]
  /** What the world charges for the attempt, whatever the outcome. */
  cost: { vitals: Partial<Vitals>; minutes: number; threat?: number }
  /** One sentence the narrator must obey, in both languages. */
  verdict: Loc
}

const BASE: Record<AttemptKind, number> = {
  say: 0.66,
  do: 0.58,
  move: 0.7,
  use: 0.72,
  observe: 0.86,
}

const CLOCK: Record<AttemptKind, number> = {
  say: 3,
  do: 10,
  move: 25,
  use: 2,
  observe: 5,
}

/** The check is not a dice game; it is a reading of the situation. */
export function classify(input: string, card?: ActionCard): AttemptKind {
  if (card) return card.kind
  const text = input.toLowerCase()
  // Firing is not walking. «به سمت آسمان شلیک می‌کنم» used to classify as `move`
  // because of «به سمت», and the narrator then described approaching someone.
  if (/شلیک|تیراندازی|تیر می‌زنم|گلوله|fire a|fire the|shoot/i.test(text)) return 'do'
  if (/می‌روم|راه می‌افتم|به سمت|head|walk|go to|run to/i.test(text)) return 'move'
  if (/می‌گویم|می‌پرسم|جواب|tell|say|ask|shout/i.test(text)) return 'say'
  // Opening a wound is not using an item; drinking is. `use` is reserved for
  // verbs that reach for something in the bag.
  if (/می‌نوشم|می‌خورم|استفاده|تزریق|drink|swallow|use the|apply/i.test(text)) return 'use'
  if (/نگاه|گوش می‌دهم|زیر نظر|look|listen|watch|scan|check/i.test(text)) return 'observe'
  return 'do'
}

/**
 * Name matching is word-based on purpose: the player writes «کریم», not
 * «سرکارگر کریم», and «قوطی آب», not «قوطی فلزی آب». A whole-string match would
 * quietly make every named thing look absent.
 */
function nameWords(name: Loc): string[] {
  return `${name.fa} ${name.en}`
    .split(/[\s،.,:;()«»"'!؟?-]+/)
    .map((word) => word.trim().toLowerCase())
    .filter((word) => (/[\u0600-\u06FF]/.test(word) ? word.length >= 3 : word.length >= 4))
}

function mentions(haystack: string, name: Loc): boolean {
  return nameWords(name).some((word) => haystack.includes(word))
}

function band(odds: number): Band {
  if (odds >= 0.85) return 'sure'
  if (odds >= 0.64) return 'likely'
  if (odds >= 0.4) return 'risky'
  return 'desperate'
}

/**
 * Read the attempt against everything that can make it harder or easier: the
 * body, the bag, the ground, the people in it, and what the character knows.
 */
export function assessAttempt(state: GameState, input: string, card?: ActionCard): Attempt {
  const haystack = input.toLowerCase()
  // Reaching for something you are actually carrying is `use`, whatever verb you
  // wrapped it in — this is the bridge between free text and the inventory.
  let kind = classify(input, card)
  if (kind === 'do' && state.inventory.some((item) => mentions(haystack, item.name))) kind = 'use'
  // Taking a thing apart to look at it is observation, not use: the player is
  // not spending the rifle, they are learning about it.
  if (inspectionTarget(input, state.inventory, state.lang)) kind = 'observe'
  const modifiers: Modifier[] = []
  let odds = BASE[kind]

  const vitals = state.player.vitals
  const push = (delta: number, fa: string, en: string) => {
    odds += delta
    modifiers.push({ delta, label: { fa, en } })
  }

  // The body.
  if (vitals.stamina < 35) push(-0.08, 'نفس کم داری', 'you are running on nothing')
  else if (vitals.stamina > 75) push(0.03, 'سرحالی', 'you have the wind for it')
  if (vitals.health < 40) push(-0.09, 'زخم اذیتت می‌کند', 'the wound is pulling')
  if (vitals.mind < 32) push(-0.06, 'ذهنت قفل کرده', 'your head is not keeping up')
  if (state.player.conditions.some((condition) => condition.severity === 'bad')) {
    push(-0.06, 'بدنت در وضعیت بدی است', 'your body is in a bad way')
  }

  // The trade. A professional job is not a brave job: without training the hand
  // does the wrong thing in the wrong order, and the world says so.
  const task = readTask(state, input)
  // A trained hand still reads as trained: below the trade band (0–20) the
  // modifier is applied either way, and past it as a small advantage.
  if (task) push(task.delta, task.note.fa, task.note.en)

  // The ground.
  if (state.scene.threat >= 3) push(-0.12, 'زیر آتش هستی', 'you are under fire')
  else if (state.scene.threat === 2) push(-0.06, 'کسی حواست را دارد', 'someone is watching')
  else if (state.scene.threat === 0) push(0.05, 'خلوت است', 'it is quiet here')

  // The bag: using something you do not carry is the most common lie a player
  // tells themselves, so it is the most expensive.
  if (kind === 'use') {
    const held = state.inventory.filter((item) => mentions(haystack, item.name))
    if (held.length) push(0.06, 'آن را داری', 'you have it on you')
    else push(-0.22, 'چیزی که می‌خواهی همراهت نیست', 'what you are reaching for is not on you')
  }

  // The people: a request lands differently on someone who owes you.
  if (kind === 'say' || kind === 'do') {
    const present = state.characters.filter((character) => character.presence === 'present')
    const absent = state.characters.find(
      (character) => character.presence !== 'present' && mentions(haystack, character.name),
    )
    if (present.length && !absent) {
      const named = present.find((character) => mentions(haystack, character.name)) ?? present[0]!
      const relation = state.relations.find((entry) => entry.id === named.id)
      const stance = relation?.stance ?? 0
      if (stance <= -40) push(-0.12, 'آن آدم از تو متنفر است', 'they are past being reasonable with you')
      else if (stance <= -15) push(-0.05, 'رابطه سرد است', 'the ground between you is cold')
      else if (stance >= 40) push(0.08, 'به تو اعتماد دارد', 'they trust you')
    }

    if (absent) {
      // You cannot negotiate with an empty room.
      push(kind === 'say' ? -0.35 : -0.15, 'آن آدم اینجا نیست', 'that person is not here')
    }
  }

  // A weapon is not a symbol. If it has been left in the damp, the fault is
  // mechanical: the bolt short-strokes and the shot is slower and less sure. The
  // player is not told a number — just that the thing in their hands is tired.
  if (/شلیک|تیر|fire|shoot/i.test(input)) {
    const weapon =
      state.inventory.find((item) => mentions(haystack, item.name)) ??
      state.inventory.find((item) => item.category === 'weapon' && item.model === 'g3')
    if (weapon?.model) {
      const band = wearBand(typeof weapon.wear === 'number' ? weapon.wear : 0)
      if (band === 'failing' || band === 'broken') {
        push(-0.18, 'گلنگدن سلاح تا آخر نمی‌آید', 'the weapon will not cycle')
      } else if (band === 'worn') {
        push(-0.07, 'سلاح در سرما سنگین شده', 'the weapon is sluggish in the cold')
      } else if (band === 'sound') {
        push(0.04, 'سلاح تمیز است', 'the weapon is clean')
      }
    }
  }

  // What the character knows: naming the thread you are working on is real
  // preparation, not flavour.
  if (state.missions.some((mission) => !isSpent(mission) && mentions(haystack, mission.title))) {
    push(0.05, 'می‌دانی دنبال چه هستی', 'you know what you are after')
  }

  // A clue you never used is still a clue.
  const liveClues = state.facts.filter((fact) => fact.status !== 'resolved').length
  if (liveClues >= 4) push(0.03, 'سرنخ‌هایت را جمع کرده‌ای', 'you have been putting pieces together')

  // A hard trade with no training is not a long shot, it is a different job:
  // the ceiling is low whatever the body and the weather are doing.
  if (task?.refusal) odds = Math.min(odds, 0.14)

  odds = Math.max(0.08, Math.min(0.97, odds))
  const bandNow = band(odds)
  const roll = draw(`${state.seed}:${state.turn}:${input}`)

  let outcome: Outcome
  if (bandNow === 'sure') outcome = 'success'
  else if (roll < odds) outcome = 'success'
  else if (roll < odds + (1 - odds) * 0.45) outcome = 'partial'
  else outcome = 'failure'

  const margin = Math.round((odds - roll) * 100) / 100

  const cost = buildCost(kind, outcome, state)
  return {
    input,
    kind,
    band: bandNow,
    odds: Math.round(odds * 100) / 100,
    roll: Math.round(roll * 100) / 100,
    outcome,
    margin,
    modifiers,
    cost,
    verdict: verdictLine(bandNow, outcome),
  }
}

function buildCost(
  kind: AttemptKind,
  outcome: Outcome,
  state: GameState,
): Attempt['cost'] {
  const minutes = CLOCK[kind] + (outcome === 'failure' ? Math.round(CLOCK[kind] * 1.6) : 0)
  if (outcome === 'success') {
    return {
      vitals: kind === 'move' ? { stamina: -3, thirst: 2 } : { stamina: -1 },
      minutes,
    }
  }

  const vitals: Partial<Vitals> = kind === 'move' ? { stamina: -7, thirst: 4, hunger: 1 } : { stamina: -3 }
  if (kind === 'do' || kind === 'move') vitals.health = -2
  if (kind === 'say') vitals.mind = -2

  return {
    vitals,
    minutes,
    ...(outcome === 'failure' && kind !== 'observe' && state.scene.threat >= 2 ? { threat: 1 } : {}),
  }
}

function verdictLine(bandNow: Band, outcome: Outcome): Loc {
  const bandFa = { sure: 'کار ساده‌ای است', likely: 'شدنی است', risky: 'سخت است', desperate: 'تقریباً ناممکن است' }[bandNow]
  const bandEn = { sure: 'this is simple', likely: 'this can work', risky: 'this is hard', desperate: 'this is nearly impossible' }[bandNow]

  if (outcome === 'success') {
    return {
      fa: `${bandFa}، و شد — ولی مجانی نبود.`,
      en: `${bandEn}, and it works — but it was not free.`,
    }
  }
  if (outcome === 'partial') {
    return {
      fa: `${bandFa}؛ نصفش شد و نصفش هزینه داشت. دقیقاً بگو چه چیزی از دست رفت.`,
      en: `${bandEn}; half of it lands, and the other half costs. Name exactly what was lost.`,
    }
  }
  return {
    fa: `${bandFa}، و نشد. شکست باید مشخص باشد: چه چیزی جلویت را گرفت — نه «تقدیر».`,
    en: `${bandEn}, and it fails. The failure must be specific: what stopped you — never "fate".`,
  }
}

/** A short player-facing line for the thread when the attempt was not clean. */
export function attemptLine(attempt: Attempt): Loc | undefined {
  if (attempt.outcome === 'success') return undefined
  const negatives = attempt.modifiers.filter((modifier) => modifier.delta < 0).slice(0, 2)
  const faReason = negatives.map((modifier) => modifier.label.fa).join('، ')
  const enReason = negatives.map((modifier) => modifier.label.en).join(', ')
  const faHead = attempt.outcome === 'failure' ? 'نشد' : 'نیمه‌کاره شد'
  const enHead = attempt.outcome === 'failure' ? 'it did not work' : 'half of it landed'

  return {
    fa: faReason ? `${faHead} — ${faReason}` : faHead,
    en: enReason ? `${enHead} — ${enReason}` : enHead,
  }
}

/** The prompt section: what happened, and what the narrator may not change. */
export function checkDirective(attempt: Attempt): string {
  const mods = attempt.modifiers.length
    ? attempt.modifiers
        .map((modifier) => `${modifier.delta > 0 ? '+' : ''}${modifier.delta.toFixed(2)} ${modifier.label.en}`)
        .join('; ')
    : 'none'

  return `CHECK (adjudicated by the engine — you narrate the result, you do not overrule it)
- the player is attempting: ${attempt.kind}
- band: ${attempt.band} (odds ${Math.round(attempt.odds * 100)}%) · roll ${attempt.roll} · margin ${attempt.margin}
- modifiers: ${mods}
- OUTCOME: ${attempt.outcome.toUpperCase()}
- what this means: ${resolveLoc(attempt.verdict, 'en')}
- ${attempt.cost.minutes} minutes pass; body cost: ${
    Object.entries(attempt.cost.vitals)
      .map(([key, value]) => `${key} ${value > 0 ? '+' : ''}${value}`)
      .join(', ') || 'none'
  }
- rules: on failure the action does NOT happen — write the specific thing that stopped it, make it cost something visible, and leave a different way open. On partial, half happens and the other half is charged. Never write a clean success on a failure band, and never write a failure on a success band: the player must be able to trust the world.`
}
