/**
 * The story director.
 *
 * Events are not drawn from a table. Every turn the director reads the state —
 * tension, how many threads are open, how long since anything actually happened,
 * how close the nearest deadline is — and says what the story *needs* next. That
 * directive goes into the prompt, so the narrator improvises inside a rhythm
 * instead of rolling dice.
 *
 * Deterministic by construction: the same state always yields the same beat,
 * which is what makes the rhythm testable and the session replayable.
 */

import { resolveLoc } from './loc.ts'
import { isSpent, sceneMinutes } from './missions.ts'
import type { GameState, Lang, Loc } from './types.ts'

export type Act = 'setup' | 'rising' | 'crisis' | 'aftermath'

export type Beat =
  | 'complication'
  | 'revelation'
  | 'escalation'
  | 'breather'
  | 'closure'
  | 'turn'

export interface Rhythm {
  act: Act
  /** 0..100 — how hard the world is pressing right now. */
  tension: number
  beat: Beat
  /** Why this beat, in the narrator's own language. */
  reason: Loc
  /** Turns since the last recorded development. */
  quiet: number
  openThreads: number
  liveClues: number
  /** Minutes until the nearest thread deadline, when there is one. */
  deadlineIn?: number
}

const BEAT_MEANING: Record<Beat, Loc> = {
  complication: {
    fa: 'یک مانع تازه بین بازیکن و هدفش بگذار؛ چیزی که با پول یا زور حل نشود.',
    en: 'Put a new obstacle between the player and their goal; something money and force cannot solve.',
  },
  revelation: {
    fa: 'یک قطعه از پازل را جابه‌جا کن؛ اطلاعاتی که معنای چیزی را که قبلاً دیده عوض کند.',
    en: 'Move one piece of the puzzle: information that changes what an earlier scene meant.',
  },
  escalation: {
    fa: 'قیمت را بالا ببر. چیزی که تا حالا رایگان بود، حالا هزینه دارد.',
    en: 'Raise the price. Something that was free until now costs something.',
  },
  breather: {
    fa: 'نفس بده. یک لحظهٔ انسانی و بی‌خطر، تا ضربهٔ بعدی جا داشته باشد.',
    en: 'Let them breathe. One human, unthreatening moment so the next blow has room.',
  },
  closure: {
    fa: 'یک نخ را ببند یا در نخ دیگر ادغام کن. بازیکن نمی‌تواند هفت آرزو را هم‌زمان حمل کند.',
    en: 'Close or merge a thread. Nobody can carry seven wants at once.',
  },
  turn: {
    fa: 'چیزی که بازیکن فکر می‌کرد می‌داند را برگردان؛ نه با دروغ، با واقعیتی که دیر رسیده.',
    en: 'Turn what the player thought they knew. Not with a lie — with a fact that arrived late.',
  },
}

const ACT_MEANING: Record<Act, Loc> = {
  setup: { fa: 'دنیا را نشان بده، نه نقشه را.', en: 'Show the world, not the map.' },
  rising: { fa: 'هر صحنه باید چیزی را بدتر کند.', en: 'Every scene should make something worse.' },
  crisis: { fa: 'حالا انتخاب‌ها گران‌اند؛ نه همه‌چیز را نجات بده.', en: 'Choices are expensive now; do not save everything.' },
  aftermath: { fa: 'هزینه را نشان بده، نه پیروزی را.', en: 'Show the cost, not the victory.' },
}

export function nearestDeadline(state: GameState): number | undefined {
  const now = sceneMinutes(state)
  const candidates = state.missions
    .filter((mission) => !isSpent(mission) && mission.expires)
    .map((mission) => {
      const expiry = mission.expires!
      return (expiry.day - 1) * 1440 + minutes(expiry.time) - now
    })
    .filter((minutesLeft) => minutesLeft > 0)
  return candidates.length ? Math.min(...candidates) : undefined
}

function minutes(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0
}

export function analyseRhythm(state: GameState): Rhythm {
  const openThreads = state.missions.filter((mission) => !isSpent(mission)).length
  const liveClues = state.facts.filter((fact) => fact.status !== 'resolved').length
  const deadlineIn = nearestDeadline(state)

  // A development is anything *new* the player learned — a clue counts, not just
  // a completed agenda. Counting only `kind: 'fact'` left the director stuck on
  // "complication" for whole sessions, which read as monotony.
  const lastDevelopment = state.facts.reduce(
    (latest, fact) => (fact.turn > 0 ? Math.max(latest, fact.turn) : latest),
    -1,
  )
  const quiet = lastDevelopment < 0 ? state.turn : state.turn - lastDevelopment

  const vitals = state.player.vitals
  const pressure =
    deadlineIn === undefined ? 0 : deadlineIn <= 30 ? 28 : deadlineIn <= 90 ? 18 : deadlineIn <= 240 ? 8 : 0
  const crowding = Math.max(0, openThreads - 2) * 6
  const injury = Math.max(0, 55 - vitals.health) * 0.35
  const exhaustion = Math.max(0, 45 - vitals.stamina) * 0.25
  const despair = Math.max(0, 45 - vitals.mind) * 0.3

  const tension = Math.round(
    Math.min(
      100,
      state.scene.threat * 16 + pressure + crowding + injury + exhaustion + despair,
    ),
  )

  const act: Act =
    tension >= 72
      ? 'crisis'
      : tension >= 44
        ? 'rising'
        : state.turn > 6 && tension < 22
          ? 'aftermath'
          : 'setup'

  const beat = chooseBeat({ act, tension, openThreads, liveClues, quiet, deadlineIn })

  const reason: Loc = {
    fa: reasonLine('fa', { act, tension, openThreads, liveClues, quiet, deadlineIn }),
    en: reasonLine('en', { act, tension, openThreads, liveClues, quiet, deadlineIn }),
  }

  return {
    act,
    tension,
    beat,
    reason,
    quiet,
    openThreads,
    liveClues,
    ...(deadlineIn === undefined ? {} : { deadlineIn }),
  }
}

interface BeatInput {
  act: Act
  tension: number
  openThreads: number
  liveClues: number
  quiet: number
  deadlineIn?: number
}

/**
 * The actual story logic, in priority order. Each rule is a property of the
 * state, never a random number.
 */
function chooseBeat(input: BeatInput): Beat {
  const { act, tension, openThreads, liveClues, quiet, deadlineIn } = input

  // Nothing to chase: the story has to hand out a direction.
  if (openThreads === 0) return 'revelation'
  // Too many open wants at once: merge or close before adding more.
  if (openThreads >= 4) return 'closure'
  // A deadline is close enough to touch.
  if (deadlineIn !== undefined && deadlineIn <= 90) return 'escalation'
  // Peak tension twice in a row is noise; the second peak is a turn.
  if (tension >= 72) return quiet <= 1 ? 'turn' : 'escalation'
  // Past the setup act, a long silence has to break. During setup the story is
  // still allowed to breathe — nothing has been owed yet.
  if (quiet >= 4 && act !== 'setup') return 'complication'
  // A pile of clues with nothing moving is an invitation to re-read them.
  if (liveClues >= 5 && openThreads <= 2) return 'revelation'
  // Low everything, and nothing has happened for a bit: let the scene breathe.
  if (tension <= 22 && quiet >= 2) return 'breather'
  return 'complication'
}

function reasonLine(lang: Lang, r: Omit<Rhythm, 'beat' | 'reason'>): string {
  const bits: string[] = []
  bits.push(lang === 'fa' ? `تنش ${r.tension}/۱۰۰` : `tension ${r.tension}/100`)
  bits.push(
    lang === 'fa' ? `${r.openThreads} نخ باز` : `${r.openThreads} open thread${r.openThreads === 1 ? '' : 's'}`,
  )
  bits.push(lang === 'fa' ? `${r.liveClues} سرنخ زنده` : `${r.liveClues} live clue${r.liveClues === 1 ? '' : 's'}`)
  if (r.deadlineIn !== undefined) {
    bits.push(
      lang === 'fa' ? `نزدیک‌ترین مهلت ${r.deadlineIn} دقیقه دیگر` : `nearest deadline in ${r.deadlineIn} min`,
    )
  }
  bits.push(
    r.quiet === 0
      ? lang === 'fa'
        ? 'همین نوبت پیش چیزی رخ داد'
        : 'something happened last turn'
      : lang === 'fa'
        ? `${r.quiet} نوبت است چیزی رخ نداده`
        : `nothing has happened for ${r.quiet} turn${r.quiet === 1 ? '' : 's'}`,
  )
  return bits.join(lang === 'fa' ? ' · ' : ' · ')
}

export function beatMeaning(beat: Beat, lang: Lang): string {
  return resolveLoc(BEAT_MEANING[beat], lang)
}

export function actMeaning(act: Act, lang: Lang): string {
  return resolveLoc(ACT_MEANING[act], lang)
}

/** The prompt section that turns the analysis into an instruction. */
export function rhythmDirective(state: GameState): string {
  const rhythm = analyseRhythm(state)
  return `RHYTHM (the pacing director, not a randomiser — obey the beat, invent the content)
- act: ${rhythm.act} — ${actMeaning(rhythm.act, 'en')}
- tension: ${rhythm.tension}/100 · open threads: ${rhythm.openThreads} · live clues: ${rhythm.liveClues} · quiet turns: ${rhythm.quiet}${rhythm.deadlineIn !== undefined ? ` · nearest deadline: ${rhythm.deadlineIn} min` : ''}
- beat for THIS turn: ${rhythm.beat}
- do: ${beatMeaning(rhythm.beat, 'en')}
- do not: stack a second unrelated catastrophe on top of the beat, and never contradict the ledger to make the beat land.
- the player's last action still decides what the scene is about; the beat decides what the scene costs.`
}
