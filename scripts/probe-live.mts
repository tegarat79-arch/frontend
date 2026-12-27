/**
 * One real turn, from a real network, through the app's own code.
 *
 * This is the test the browser could not run for us: it asks the gateway exactly
 * what the published page asks (same probe, same opening prompt, same parser) and
 * prints what came back, so "the narrator is not connected" becomes a line with a
 * cause instead of a guess.
 */
import { freshState } from '../src/core/content.ts'
import { createDirectTransport, probeDirect } from '../src/core/transport.ts'
import { fallbackRoutes } from '../src/core/providers.ts'
import { defaultSettings } from '../src/core/persistence.ts'
import { openScene } from '../src/core/opening.ts'
import { applyOrigin, makeOrigin } from '../src/core/origin.ts'
import { parseReply } from '../src/core/parse.ts'
import { promptCap } from '../src/core/prompt.ts'

const settings = {
  ...defaultSettings,
  // `RAVI_MODEL=kilo-auto/free npm run probe:live` reproduces a small prompt budget:
  // the auto router's upstream is the one that answered 413 with a 16 000-char cap.
  ...(process.env.RAVI_MODEL ? { model: process.env.RAVI_MODEL } : {}),
  ...(process.env.RAVI_BASE ? { baseUrl: process.env.RAVI_BASE } : {}),
}
console.log('=== PROBE ===')
const probe = await probeDirect(settings, 15_000, fallbackRoutes(settings))
console.log(JSON.stringify({ mode: probe.mode, provider: probe.provider, model: probe.model, baseUrl: probe.baseUrl, detail: probe.detail, steps: probe.steps }, null, 2))

if (probe.mode !== 'model') {
  console.log('=== NO NARRATOR ===')
  process.exit(0)
}

const baseUrl = probe.baseUrl ?? settings.baseUrl
// `RAVI_FORCE_MODEL=1` keeps the requested id even when the catalogue offers a better
// one — the only way to reproduce a specific upstream's ceilings on purpose.
const forced = process.env.RAVI_FORCE_MODEL === '1' && process.env.RAVI_MODEL
const model = forced ? process.env.RAVI_MODEL! : (probe.model ?? settings.model)
console.log('=== OPENING ===', baseUrl, model, 'cap:', promptCap() ?? 'unknown')

const state = applyOrigin(
  freshState('fa', 3),
  makeOrigin(
    {
      name: 'سارا',
      temperament: 'آرام',
      looks: 'لاغر',
      past: 'کارگر بارانداز',
      context: 'برای پیدا کردن برادرم آمده‌ام',
      start: 'پشت بام مسجد',
    },
    3,
  ),
)

const transport = createDirectTransport({ baseUrl, model, timeoutMs: 60_000 })
const started = Date.now()
try {
  const next = await openScene(state, { transport })
  console.log('OPENED IN', Date.now() - started, 'ms', 'cap now:', promptCap() ?? 'unknown')
  console.log('PLACE', JSON.stringify(next.scene.place), 'TIME', next.scene.time, 'WEATHER', JSON.stringify(next.scene.weather))
  console.log('CAST', next.characters.map((c) => c.name.fa).join(' | '))
  console.log('ITEMS', next.inventory.map((i) => i.name.fa).join(' | '))
  console.log('CARDS', next.cards.length)
  const prose = next.log[0]?.text.fa ?? ''
  console.log('WORDS', prose.trim().split(/\s+/).filter(Boolean).length)
  console.log('FOREIGN', /[A-Za-z\u0400-\u04FF\u0900-\u0D7F\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]/.test(prose) ? 'yes' : 'no')
  console.log('PROSE', prose.slice(0, 400))
} catch (error) {
  console.log('OPEN FAILED IN', Date.now() - started, 'ms:', error instanceof Error ? error.message : error)
  // Ask the same model one raw question, so the failure has a body next to it.
  try {
    const raw = await transport({
      system: 'You are a test. Answer in one short sentence of Persian.',
      messages: [{ role: 'user', content: 'یک جمله بگو.' }],
      lang: 'fa',
    })
    console.log('RAW SAMPLE:', raw.raw.slice(0, 600))
    console.log('PARSED SAMPLE:', JSON.stringify(parseReply(raw.raw)).slice(0, 300))
  } catch (inner) {
    console.log('RAW ALSO FAILED:', inner instanceof Error ? inner.message : inner)
  }
}
