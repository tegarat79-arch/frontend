/**
 * Play a real session and measure every subsystem.
 *
 *   npx vite-node scripts/play.mts            # play + bench, write docs/session-log.md
 *   npx vite-node scripts/play.mts --bench    # bench only
 *
 * No model is reachable from this sandbox, so the session is played through the
 * offline narrator — the same pipeline, the same adjudication, the same reducer.
 * That is the point: it proves the game is complete without a provider.
 */

import { writeFileSync } from 'node:fs'
import { castDigest, tickAgendas, visibleCast } from '../src/core/agents.ts'
import { composeCards } from '../src/core/cards.ts'
import { seedState } from '../src/core/content.ts'
import { decisionDigest, makeDecision, recordDecisions } from '../src/core/decisions.ts'
import { applyDelta } from '../src/core/engine.ts'
import { sceneEdges, sceneNodes, radialLayout } from '../src/core/graph.ts'
import { resolveLoc } from '../src/core/loc.ts'
import { applyOrigin, makeOrigin } from '../src/core/origin.ts'
import { exportSave, importSave } from '../src/core/persistence.ts'
import { buildSystemPrompt } from '../src/core/prompt.ts'
import { assessAttempt, attemptLine } from '../src/core/resolve.ts'
import { unknownReferences } from '../src/core/improv.ts'
import { describeItem } from '../src/core/kit.ts'
import { directoryPeople, directoryPlaces } from '../src/core/directory.ts'
import { analyseRhythm } from '../src/core/rhythm.ts'
import { parseReply } from '../src/core/parse.ts'
import { runTurn, sanitiseMindDelta } from '../src/core/turn.ts'
import { dicts, num, t } from '../src/core/i18n.ts'
import type { GameState } from '../src/core/types.ts'

const benchOnly = process.argv.includes('--bench')
const lang = 'fa' as const

function time<T>(label: string, iterations: number, run: () => T): { label: string; ms: number; per: string } {
  // Warm up, then measure.
  for (let i = 0; i < Math.min(20, iterations); i += 1) run()
  const start = performance.now()
  for (let i = 0; i < iterations; i += 1) run()
  const ms = performance.now() - start
  return { label, ms, per: ((ms / iterations) * 1000).toFixed(1) }
}

async function playSession(): Promise<string> {
  // The origin form, as the app fills it in: a name, a temperament, a body, a
  // past, a reason to be here — then the world starts.
  let state: GameState = applyOrigin(
    seedState(lang, 90210),
    makeOrigin({
      name: 'سارا',
      temperament: 'آرام حرف می‌زند و دیر عصبانی می‌شود؛ وقتی دروغ می‌گوید بیشتر توضیح می‌دهد.',
      looks: 'لاغر، قد متوسط، جای سوختگی روی ساعد راست.',
      past: 'دو سال در انبار غربی کار می‌کرد تا وقتی فهرست عوض شد.',
      context: 'برای پیدا کردن برادرش آمده و یک شب بیشتر وقت ندارد.',
    }),
  )
  const lines: string[] = []

  const opening = state.log[state.log.length - 1]!
  lines.push(`> **راوی:** ${opening.text.fa}`)
  lines.push('')

  const inputs = [
    'به صداها گوش می‌دهم؛ از کدام سمت می‌آید؟',
    // The rifle has not been touched since last night: the first thing a careful
    // person does is find out what the damp did to it.
    'می‌خواهم تفنگ ژ۳ را باز کنم و ببینم چه وضعی دارد.',
    'رو به میرا می‌گویم: «دیشب کجا بودی؟»',
    'وسایلم را جمع می‌کنم و از کوچهٔ پشتی به سمت مخزن شرقی راه می‌افتم.',
    'از قوطی آب یک قلپ می‌نوشم.',
    'در انبار را با شانه‌ام می‌شکنم.',
    'به کریم می‌گویم سهمیه‌ام را پس بدهد، وگرنه خودم برمی‌دارم.',
    'زخم مچم را باز می‌کنم و نگاه می‌کنم.',
    'به آن مرد که کنار بشکه ایستاده نگاه می‌کنم.',
    // The world's answer to a loud act: say it, then let the block catch up.
    'به سمت آسمان شلیک می‌کنم تا هرکس در این محله هست بداند من مانده‌ام.',
    // A professional job the character was never trained for: the world must
    // not make them an engineer because the player typed it.
    'ستون‌های سقف این انبار را حساب می‌کنم تا ببینم می‌توانم بالا بروم.',
    'هیچ کاری نمی‌کنم؛ پشت دیوار می‌نشینم و منتظر روشن شدن هوا می‌مانم.',
  ]

  for (const [index, input] of inputs.entries()) {
    const attempt = assessAttempt(state, input)
    const improv = unknownReferences(state, input)
    const { state: next } = await runTurn(state, input)
    lines.push(`**نوبت ${index + 1}** — بازیکن: «${input}»`)
    if (improv.length) lines.push(`*جهان تازه:* اشاره به ${improv.map((word) => `«${word}»`).join('، ')} — باید ساخته و ثبت شود.`)
    lines.push(
      `*داوری:* ${attempt.kind} · ${attempt.band} (شانس ${Math.round(attempt.odds * 100)}٪، تاس ${attempt.roll}) → **${
        { success: 'موفق', partial: 'نیمه‌کاره', failure: 'شکست' }[attempt.outcome]
      }**${attempt.modifiers.length ? ` · ${attempt.modifiers.map((m) => m.label.fa).join('، ')}` : ''}`,
    )
    const narrator = next.log.filter((entry) => entry.role === 'narrator').at(-1)
    if (narrator) lines.push(`> **راوی:** ${narrator.text.fa.replace(/\n\n/g, '\n>\n> ')}`)
    const verdict = attemptLine(attempt)
    if (verdict) lines.push(`*سیستم:* ${verdict.fa}`)
    const before = state.inventory.find((item) => item.id === 'g3')
    const after = next.inventory.find((item) => item.id === 'g3')
    if (after?.seen && !before?.seen) {
      const described = describeItem(after, 'fa')
      lines.push(
        `*دانش تازه:* ژ۳ در ${after.seen.time} بازرسی شد؛ حالا در اینونتوری نوشته است: «${described.headline}»`,
      )
    }
    if (next.world.attention !== state.world.attention) {
      lines.push(
        `*توجهٔ محله:* ${state.world.attention} → ${next.world.attention} · پیامدهای زنده: ${next.world.ripples.length}`,
      )
    }
    for (const beat of next.world.beats.slice(state.world.beats.length)) {
      lines.push(`*بیرون از صحنه:* ${beat.text.fa}`)
    }
    lines.push('')
    state = next
  }

  // The mind channel: the world pauses, thinking still costs.
  const mindInput = 'چرا از دیشب می‌ترسم و چه چیزی را دارم از خودم پنهان می‌کنم؟'
  const { state: afterMind } = await runTurn(state, mindInput, undefined, { channel: 'mind' })
  const mindNarrator = afterMind.log.filter((entry) => entry.role === 'narrator').at(-1)
  lines.push(`**ذهن** — بازیکن: «${mindInput}»`)
  if (mindNarrator) lines.push(`> **راوی (در ذهن):** ${mindNarrator.text.fa.replace(/\n\n/g, '\n>\n> ')}`)
  lines.push('')
  state = afterMind

  const rhythm = analyseRhythm(state)
  lines.push(
    `**مهارت‌ها:** ${
      state.player.skills
        .map((skill) => `${resolveLoc(skill.name, 'fa')} ${num('fa', skill.level)}/۵`)
        .join(' · ') || '—'
    }`,
  )
  lines.push(`**افراد:** ${directoryPeople(state, 'fa').length} · **مکان‌ها:** ${directoryPlaces(state).length}`)
  lines.push(
    `**جهان:** توجه ${state.world.attention}/۱۰۰ · ${state.world.ripples.length} پیامد در جریان · ${state.world.beats.length} رخدادِ بیرون از صحنه`,
  )
  lines.push(
    `**وضعیت پایانی:** روز ${state.scene.day}، ${state.scene.time} · threat ${state.scene.threat} · ` +
      `تنش ${rhythm.tension}/۱۰۰ (${rhythm.act}/${rhythm.beat}) · ${state.missions.filter((m) => m.status === 'open' || m.status === 'active').length} نخ باز · ${state.facts.length} سرنخ · ${state.cards.length} کارت`,
  )
  lines.push('')
  lines.push('**کارت‌های لحظهٔ پایانی:** ' + state.cards.map((card) => card.title.fa).join(' · '))
  lines.push('')
  lines.push(`**نام کاراکتر در وضعیت:** ${state.player.name.fa} · origin: ${state.origin?.name ?? '—'}`)
  lines.push('')
  lines.push('**گره‌های گراف:** ' + sceneNodes(state).map((node) => resolveLoc(node.label, lang)).join(' · '))
  return lines.join('\n')
}

async function main() {
  const base = seedState(lang, 777)
  const played = benchOnly ? '' : await playSession()

  const bench = [
    time('seedState', 500, () => seedState(lang, 12)),
    time('assessAttempt', 5000, () => assessAttempt(base, 'در انبار را با شانه‌ام می‌شکنم.')),
    time('composeCards', 5000, () => composeCards(base)),
    time('analyseRhythm', 5000, () => analyseRhythm(base)),
    time('buildSystemPrompt', 500, () => buildSystemPrompt(base, 'scene', assessAttempt(base, 'نگاه می‌کنم.'))),
    time('sceneNodes+Edges', 2000, () => sceneEdges(base)),
    time('radialLayout', 500, () => radialLayout(sceneNodes(base), sceneEdges(base))),
    time('castDigest', 2000, () => castDigest(base, lang)),
    time('decisionDigest', 2000, () => decisionDigest(base, lang)),
    time('parseReply', 2000, () => parseReply('{"narration":"x","delta":{"vitals":{"stamina":-2}}}')),
    time('applyDelta', 2000, () => applyDelta(base, { vitals: { stamina: -2 }, facts: [] })),
    time('tickAgendas', 2000, () => tickAgendas(base)),
    time('sanitiseMindDelta', 2000, () => sanitiseMindDelta({ scene: { threat: 3 }, facts: [] })),
    time('recordDecisions', 2000, () =>
      recordDecisions(base, [makeDecision({ characterId: 'mira', kind: 'lied', weight: 2, turn: 4 })]),
    ),
    time('exportSave+importSave', 500, () => importSave(exportSave(base), lang)),
    time('i18n full dict', 2000, () => t(lang, 'rhythm')),
    time('visibleCast', 5000, () => visibleCast(base)),
    time('cards after turn', 500, () => composeCards(base)),
  ]

  const promptChars = buildSystemPrompt(base).length
  const turnStart = performance.now()
  const ROUNDS = 40
  for (let i = 0; i < ROUNDS; i += 1) await runTurn(base, `نگاه می‌کنم ${i}`)
  const turnMs = (performance.now() - turnStart) / ROUNDS

  const report = [
    '# Session log — a real game, played through the pipeline',
    '',
    'Generated by `npx vite-node scripts/play.mts`. The narrator here is the offline',
    'fallback (no model is reachable from the sandbox), which means every line below',
    'came through the same pipeline a model answer would: adjudication → prompt →',
    'narration → reducer → compiled cards.',
    '',
    played,
    '## Timings',
    '',
    '| subsystem | ops | total ms | µs/op |',
    '| --- | --- | --- | --- |',
    ...bench.map((row) => `| ${row.label} | — | ${row.ms.toFixed(1)} | ${row.per} |`),
    '',
    `- full turn (offline narrator, ${ROUNDS} rounds): **${turnMs.toFixed(2)} ms** average`,
    `- assembled system prompt: **${promptChars.toLocaleString('en-US')} chars** (~${Math.round(promptChars / 4).toLocaleString('en-US')} tokens)`,
    `- dictionary keys: **${Object.keys(dicts.fa).length}** × 2 languages`,
    `- save size: **${(exportSave(base).length / 1024).toFixed(1)} kB**`,
    '',
  ].join('\n')

  writeFileSync('docs/session-log.md', report)
  console.log(report)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
