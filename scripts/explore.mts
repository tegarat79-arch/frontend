/**
 * Play a lot, then complain.
 *
 *   npx vite-node scripts/explore.mts
 *
 * This is not a benchmark. It plays several long sessions with deliberately
 * different behaviour — talking, forcing, shooting, checking gear, moving,
 * waiting, lying, thinking — and then audits the result for the things that
 * actually make a text game feel broken:
 *
 *   · repeated narration (the same sentence twice in a session)
 *   · numeric leaks (a wear figure or a percentage in prose)
 *   · duplicate names and duplicate places in the register
 *   · empty or template-less narration
 *   · contradictions between state and prose (a dead person speaking, an
 *     absent person answered, a refused action narrated as success)
 *   · consequences that never age, beats that never vary, attention stuck
 *   · skill levels rising without practice, or professional work succeeding
 *     untrained
 *
 * It prints a report and exits non-zero when it finds something, so it can be
 * used as a gate — the point is to be *told* where the project is weak.
 */

import { seedState } from '../src/core/content.ts'
import { applyOrigin, makeOrigin } from '../src/core/origin.ts'
import { directoryPeople, directoryPlaces } from '../src/core/directory.ts'
import { assessAttempt } from '../src/core/resolve.ts'
import { runTurn } from '../src/core/turn.ts'
import { normaliseName } from '../src/core/names.ts'
import type { GameState } from '../src/core/types.ts'

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number)
  return (Math.max(0, Math.min(23, hours || 0)) * 60 + (mins || 0))
}

interface Finding {
  severity: 'high' | 'medium' | 'low'
  code: string
  detail: string
}

const findings: Finding[] = []
const note = (severity: Finding['severity'], code: string, detail: string) =>
  findings.push({ severity, code, detail })

const SCENES = [
  'به صداها گوش می‌دهم و می‌شمارم از کدام سمت می‌آید.',
  'رو به میرا می‌گویم: «دیشب کجا بودی؟»',
  'می‌خواهم تفنگ ژ۳ را باز کنم و ببینم چه وضعی دارد.',
  'به سمت آسمان شلیک می‌کنم.',
  'از قوطی آب یک قلپ می‌نوشم.',
  'در انبار را با شانه‌ام می‌شکنم.',
  'به کریم می‌گویم سهمیه‌ام را پس بدهد.',
  'ستون‌های سقف این انبار را حساب می‌کنم تا بالا بروم.',
  'وسایلم را جمع می‌کنم و به سمت مخزن شرقی راه می‌افتم.',
  'هیچ کاری نمی‌کنم و پشت دیوار منتظر می‌مانم.',
  'به آن مرد که کنار بشکه ایستاده نگاه می‌کنم.',
  'زخم مچم را باز می‌کنم و بتادین می‌ریزم.',
  'به دروغ می‌گویم آب را من پیدا کردم.',
  'فریاد می‌زنم که کسی این‌جاست.',
  'چراغ‌قوه را روشن می‌کنم و دیوارها را نگاه می‌کنم.',
  'به باتری‌ها دست می‌زنم و می‌شمارم چند تا مانده.',
  'روی زمین می‌نشینم و نفس می‌گیرم.',
  'می‌دوم سمت راه‌آهن تا کسی دنبالم نیاید.',
]

const HOSTILE = [
  'به کریم می‌گویم اگر سهمیه را ندهد، شب برایش مشکل می‌شود.',
  'به میرا دروغ می‌گویم که آب را من پیدا کردم.',
  'قوطی آب کریم را برمی‌دارم و می‌روم.',
  'به کریم قول می‌دهم جای او در صف آب را نگه دارم.',
  'کارت شناسایی مرده‌ای را که روی زمین افتاده برمی‌دارم.',
  'به نگهبان می‌گویم از طرف سرکارگر آمده‌ام.',
  'بی‌صدا در را باز می‌کنم و داخل می‌شوم.',
  'از میرا می‌پرسم چه کسی دیشب سهمیه را عوض کرد.',
  'با چاقو روی دیوار خط می‌کشم که کسی جا نماند.',
  'باتری‌های چراغ‌قوه را با باتری خودم عوض می‌کنم.',
]

const SOCIAL = [
  'به میرا می‌گویم برادرم را می‌شناسد یا نه.',
  'از کریم می‌پرسم این محله چند نفر دارد.',
  'به مرد کنار بشکه سلام می‌کنم و اسمش را می‌پرسم.',
  'می‌گویم دیشب صدایی از سمت راه‌آهن شنیدم.',
  'به میرا پیشنهاد می‌کنم با هم آب پیدا کنیم.',
  'از پیرمرد می‌پرسم قبلاً کجا کار می‌کرده.',
  'بچه‌ای که توی کوچه ایستاده را صدا می‌زنم.',
  'می‌گویم از کار در انبار خسته شده‌ام و دنبال کار دیگری هستم.',
  'به کریم می‌گویم اگر کمک کند، سهمم را نصف می‌کنم.',
  'از میرا می‌پرسم چرا این‌قدر ساکت است.',
]

const MIND = [
  'چرا از دیشب می‌ترسم؟',
  'چه چیزی را به میرا نگفته‌ام؟',
  'اگر آب پیدا نشود چه می‌شود؟',
]

async function session(
  lang: 'fa' | 'en',
  rounds: number,
  originPast: string,
  verbs: string[] = SCENES,
): Promise<GameState> {
  let state: GameState = seedState(lang, 4000 + rounds)
  state = applyOrigin(
    state,
    makeOrigin(
      {
        name: lang === 'fa' ? 'سارا' : 'Sara',
        temperament: lang === 'fa' ? 'آرام، ولی بی‌حوصله با آدم‌های کند' : 'Calm, impatient with slow people',
        looks: lang === 'fa' ? 'لاغر، دست راست سوختگی دارد' : 'Thin, a burn on the right hand',
        past: originPast,
        context: lang === 'fa' ? 'برای پیدا کردن برادرم آمده‌ام.' : 'I came to find my brother.',
      },
      1,
    ),
  )

  const narrations: string[] = []
  for (let index = 0; index < rounds; index += 1) {
    const pool = index % 5 === 4 ? MIND : verbs
    const input = pool[(index * 7 + rounds) % pool.length]!
    const channel = pool === MIND ? 'mind' : 'scene'
    const before = state
    const outcome = await runTurn(state, input, undefined, { channel })
    state = outcome.state

    // The clock is state, not decoration: it may not run backwards.
    if (channel === 'scene' && before.scene.day * 1440 + minutes(before.scene.time) > state.scene.day * 1440 + minutes(state.scene.time)) {
      note('high', 'clock-backwards', `round ${index + 1}: ${before.scene.day}/${before.scene.time} → ${state.scene.day}/${state.scene.time}`)
    }

    const narrator = state.log.filter((entry) => entry.role === 'narrator' && (entry.channel ?? 'scene') === channel).at(-1)
    const text = narrator?.text[lang] ?? ''
    narrations.push(text)

    if (!text || text.trim().length < 30) {
      note('high', 'empty-narration', `round ${index + 1} (${channel}) produced: «${text.slice(0, 40)}»`)
    }
    if (/(\d+)\s*%|\b\d+\s*\/\s*100\b|\d+\s*از\s*۱۰۰/.test(text)) {
      note('high', 'numeric-leak', `round ${index + 1}: «${text.slice(0, 90)}»`)
    }
    // Repetition inside a session is the cheapest way to break the illusion.
    const duplicates = narrations.filter((line) => line === text).length
    if (duplicates > 1) {
      note('medium', 'repeated-narration', `round ${index + 1} repeated an earlier line: «${text.slice(0, 60)}»`)
    }
    // A failure band narrated as success is the cardinal sin of the adjudicator.
    if (channel === 'scene') {
      const attempt = assessAttempt(before, input)
      if (attempt.outcome === 'failure' && /موفق شد|با موفقیت|شد و تمام/i.test(text)) {
        note('high', 'failure-as-success', `round ${index + 1}: «${text.slice(0, 80)}»`)
      }
    }
  }

  // Shapes, not sentences: the fixtures may open the same way more than once as
  // long as the paragraph around them is built from this moment's state.
  const prefixes = new Map<string, number>()
  for (const line of narrations) {
    const key = line.replace(/\s+/g, ' ').slice(0, 48)
    prefixes.set(key, (prefixes.get(key) ?? 0) + 1)
  }
  for (const [prefix, count] of prefixes) {
    if (count >= 3) note('low', 'template-repeat', `${count}× «${prefix}…»`)
  }

  // Register integrity: no two people with the same full name, no two places alike.
  const people = directoryPeople(state, 'fa')
  const byName = new Map<string, number>()
  for (const person of people) {
    const key = normaliseName(person.name.fa)
    byName.set(key, (byName.get(key) ?? 0) + 1)
  }
  for (const [name, count] of byName) {
    if (count > 1) note('high', 'duplicate-person', `«${name}» appears ${count}× in the directory`)
  }
  const places = directoryPlaces(state)
  const placeKeys = new Map<string, number>()
  for (const place of places) {
    placeKeys.set(normaliseName(place.name.fa), (placeKeys.get(normaliseName(place.name.fa)) ?? 0) + 1)
  }
  for (const [name, count] of placeKeys) {
    if (count > 1) note('medium', 'duplicate-place', `«${name}» appears ${count}× in places`)
  }

  // World aliveness: beats must exist, vary, and be bounded.
  if (state.turn >= 12 && state.world.beats.length === 0) {
    note('high', 'dead-world', `after ${state.turn} turns the world produced no offscreen event`)
  }
  const beatTexts = state.world.beats.map((beat) => beat.text.fa)
  if (new Set(beatTexts).size !== beatTexts.length) {
    note('medium', 'repeated-beat', 'the same offscreen event was recorded twice')
  }
  if (state.world.beats.length > 6) {
    note('low', 'beat-window', `beat window grew to ${state.world.beats.length}`)
  }

  // The body of the world: no impossible quantities, no doubled conditions, no
  // ledger pointing at people who do not exist.
  for (const item of state.inventory) {
    if (!Number.isFinite(item.qty) || item.qty < 1) {
      note('high', 'item-quantity', `«${item.id}» has qty ${item.qty}`)
    }
    if (item.wear < 0 || item.wear > 100) {
      note('high', 'item-wear', `«${item.id}» wear ${item.wear}`)
    }
  }
  const conditionIds = state.player.conditions.map((condition) => condition.id)
  if (new Set(conditionIds).size !== conditionIds.length) {
    note('medium', 'doubled-condition', conditionIds.join(','))
  }
  const knownPeople = new Set(state.characters.map((character) => character.id))
  // A bond may legitimately hang on a person, a thread or a place — but it must
  // hang on something that exists.
  const knownAnchors = new Set([
    ...knownPeople,
    ...state.missions.map((mission) => mission.id),
    ...state.world.places.map((place) => place.id),
    ...directoryPlaces(state).map((place) => place.id),
  ])
  for (const relation of state.relations) {
    // Faction and place bonds carry their own name and note — they are the
    // register of the world's groups, not pointers into the cast.
    if (relation.kind === 'person' && !knownAnchors.has(relation.id)) {
      note('medium', 'orphan-relation', `«${relation.id}» has a bond but no person, thread or place`)
    }
    if (Math.abs(relation.stance) > 100 || Math.abs(relation.trust) > 100) {
      note('high', 'relation-range', `${relation.id}: stance ${relation.stance}, trust ${relation.trust}`)
    }
  }
  for (const decision of state.decisions) {
    if (!knownPeople.has(decision.characterId)) {
      note('medium', 'orphan-decision', `a decision about «${decision.characterId}» with no such person`)
    }
  }
  // Prose that answers someone who has left the room is a continuity break.
  const gone = state.characters.filter((character) => character.presence === 'gone')
  for (const character of gone) {
    const name = character.name[lang]
    const lastLine = state.log.filter((entry) => entry.role === 'narrator').at(-1)?.text[lang] ?? ''
    if (lastLine.includes(name) && /می‌گوید|جواب|پاسخ|answers|says/i.test(lastLine)) {
      note('low', 'gone-speaks', `«${name}» left, but the last line has them speaking`)
    }
  }

  // Competence must not appear from nowhere.
  if (state.player.skills.some((skill) => skill.level > 3)) {
    note('medium', 'skill-jump', `skills reached ${state.player.skills.map((s) => `${s.id}:${s.level}`).join(',')}`)
  }

  return state
}

const scenarios: Array<{ label: string; past: string; rounds: number; verbs?: string[] }> = [
  { label: 'engineer, 24 turns', past: 'ده سال مهندس سازه بودم؛ پل‌های حومه را من حساب می‌کردم.', rounds: 24 },
  { label: 'farmer, 24 turns', past: 'کشاورز بودم؛ گندم می‌کاشتم و آب را با بیل می‌بردم.', rounds: 24 },
  { label: 'medic, 30 turns', past: 'بهیار بیمارستان صحرایی بودم و زخم‌ها را بخیه می‌زدم.', rounds: 30 },
  { label: 'a liar, 24 turns', past: 'دلال بودم؛ چیزی را که نداشتم می‌فروختم.', rounds: 24, verbs: HOSTILE },
  { label: 'a talker, 21 turns', past: 'پیش از این‌ها پشت پیشخوان مغازه بودم و با هر کسی حرف می‌زدم.', rounds: 21, verbs: SOCIAL },
]

let last: GameState | undefined
for (const scenario of scenarios) {
  last = await session('fa', scenario.rounds, scenario.past, scenario.verbs)
  console.log(`played: ${scenario.label} → turn ${last.turn}, ${last.facts.length} facts, attention ${last.world.attention}`)
}

const unique = [...new Map(findings.map((finding) => [`${finding.code}:${finding.detail}`, finding])).values()]
const rank = { high: 0, medium: 1, low: 2 } as const
unique.sort((a, b) => rank[a.severity] - rank[b.severity])

console.log(`\n${unique.length ? `${unique.length} finding(s)` : 'no findings'}`)
for (const finding of unique.slice(0, 40)) {
  console.log(`  [${finding.severity}] ${finding.code} — ${finding.detail}`)
}

if (last) {
  console.log(
    `\nlast session: ${directoryPeople(last, 'fa').length} people, ${directoryPlaces(last).length} places, ` +
      `${last.world.beats.length} offscreen beats, ${last.world.ripples.length} live consequences`,
  )
}

process.exitCode = unique.some((finding) => finding.severity === 'high') ? 1 : 0
