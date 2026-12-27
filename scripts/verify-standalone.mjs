/**
 * Does the *package* work?
 *
 *   npm run build:single && node scripts/verify-standalone.mjs
 *
 * The screenshots drive the dev server. This drives the thing a stranger would
 * actually download: `dist/ravi-standalone.html`, opened from `file://`, with the
 * network cut off at the browser level. If the game needs a server, a fetch or a
 * CDN to open its eyes, this fails — and that is exactly what it is for.
 *
 * It also asserts the two promises that are easy to break in a refactor:
 *   · the narrator answers without any model (the labelled offline narrator),
 *   · the status sheet shows competences as prose, with no figure anywhere.
 *
 * One request is *expected*: the boot probe to the gateway's `/models`, because
 * the app is supposed to try the model before it settles for the offline voice.
 * That probe is aborted here, so this also proves the honest failure path — the
 * badge says offline and the settings sheet says why, rather than hanging.
 */

import { existsSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'

const FILE = process.env.RAVI_FILE ?? 'dist/ravi-standalone.html'
const OUT = 'docs/shots'
mkdirSync(OUT, { recursive: true })

if (!existsSync(FILE)) {
  console.error(`✗ ${FILE} is missing — run: npm run build:single`)
  process.exit(1)
}

const origin = {
  name: 'سارا',
  past: 'کارگر بارانداز بودم؛ کیسه و بشکه جابه‌جا می‌کردم.',
  looks: 'لاغر، جای سوختگی روی ساعد راست.',
}

const turns = [
  'بشکه‌های آب را روی شانه بلند می‌کنم و تا انبار حمل می‌کنم.',
  'به سمت مخزن شرقی می‌روم و راه را نگاه می‌کنم.',
  'با میرا حرف می‌زنم و می‌پرسم دیشب کجا بود.',
]

const fail = (message) => {
  console.error(`✗ ${message}`)
  process.exitCode = 1
}

const browser = await puppeteer.launch({
  args: [...chromium.args, '--no-sandbox', '--font-render-hinting=none', '--lang=fa'],
  defaultViewport: { width: 1440, height: 940, deviceScaleFactor: 1 },
  executablePath: await chromium.executablePath(),
  headless: true,
})

try {
  const page = await browser.newPage()

  // The point of the exercise: no network at all.
  await page.setRequestInterception(true)
  const outside = []
  const probes = []
  const GATEWAY = 'https://api.kilo.ai/api/gateway/'
  page.on('request', (request) => {
    const url = request.url()
    const local = url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')
    if (url.startsWith(GATEWAY)) probes.push(url)
    else if (!local) outside.push(url)
    // Everything is cut, including the gateway: the point is the fallback.
    if (local) request.continue()
    else request.abort()
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto(pathToFileURL(FILE).href, { waitUntil: 'load' })
  await page.waitForSelector('.origin__panel', { timeout: 20_000 })
  console.log('✓ the form opens from file:// with no server')
  if (probes.length) console.log(`✓ it asked the gateway first (${probes[0]})`)
  else fail('the app never probed the gateway — it gave up before trying the model')

  await page.type('.origin__field[data-field="name"] input', origin.name)
  await page.type('.origin__field[data-field="past"] textarea', origin.past)
  await page.type('.origin__field[data-field="looks"] textarea', origin.looks)
  await page.click('.origin__start')
  await page.waitForSelector('.composer__field textarea', { timeout: 20_000 })
  await page.waitForSelector('.thread .turn--narrator', { timeout: 20_000 })
  console.log('✓ a session starts and the narrator speaks')

  // The probe was cut, so the app must say so — not sit on a spinner, and not
  // claim the model is answering.
  await page.waitForFunction(() => Boolean(document.querySelector('.sidebar__model[data-mode]')), {
    timeout: 20_000,
  })
  const badge = await page.evaluate(() => {
    const node = document.querySelector('.sidebar__model[data-mode]')
    return {
      mode: node?.getAttribute('data-mode') ?? '',
      text: (node?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      title: node?.getAttribute('title') ?? '',
    }
  })
  if (badge.mode === 'offline' && /آفلاین|offline/i.test(badge.text)) {
    console.log(`✓ the badge is honest after the cut probe: ${badge.text}`)
    console.log(`  (${badge.title})`)
  } else {
    fail(`the badge claims a model after a failed probe: ${badge.mode} / ${badge.text}`)
  }

  for (const [index, text] of turns.entries()) {
    const before = await page.$$eval('.thread .turn--narrator', (nodes) => nodes.length)
    await page.click('.composer__field textarea')
    await page.type('.composer__field textarea', text, { delay: 1 })
    await page.keyboard.press('Enter')
    await page.waitForFunction(
      (count) => document.querySelectorAll('.thread .turn--narrator').length > count,
      { timeout: 25_000 },
      before,
    )
    await new Promise((resolve) => setTimeout(resolve, 250))
    console.log(`✓ turn ${index + 1} lands offline`)
  }

  // The typeface has to come from inside the file. A `/fonts/…` path resolves to
  // file:///fonts/… from disk, fails silently and leaves the page in a fallback
  // font — which is how a "single file" quietly stops being one.
  const fontInside = await page.evaluate(async () => {
    await document.fonts.ready
    return document.fonts.check('16px Vazirmatn')
  })
  if (fontInside) console.log('✓ Vazirmatn is inlined and loaded')
  else fail('the page is not using the inlined font (a /fonts/ path survived the build)')

  // The status sheet: competences in words, no digits in the section.
  await page.evaluate(() => {
    const pills = [...document.querySelectorAll('.composer .pill')]
    const status = pills.find((pill) => (pill.textContent ?? '').includes('وضعیت'))
    status?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await page.waitForFunction(() => Boolean(document.querySelector('.status__heading')), { timeout: 10_000 })
  const sheet = await page.evaluate(() => {
    const headings = [...document.querySelectorAll('.status__heading')]
    const competence = headings.find((node) => (node.textContent ?? '').includes('توانایی'))
    if (!competence) return null
    const section = competence.closest('section') ?? competence.parentElement
    return (section?.textContent ?? '').replace(/\s+/g, ' ').trim()
  })
  const rows = await page.$$eval('.trait__value', (nodes) => nodes.map((node) => node.textContent ?? ''))
  if (!sheet) fail('the status sheet has no competences section')
  else if (!rows.length) fail('the competences section has no rows')
  else {
    for (const row of rows) {
      if (/\d|[۰-۹]/.test(row)) fail(`a competence row printed a figure: ${row}`)
    }
    console.log(`✓ ${rows.length} competences on the sheet, in words only`)
  }

  await page.screenshot({ path: `${OUT}/09-standalone-file.png` })
  console.log('✓ screenshot: docs/shots/09-standalone-file.png')

  if (outside.length) {
    fail(`the page reached past the gateway: ${outside.slice(0, 3).join(', ')}`)
  } else {
    console.log('✓ nothing but the gateway probe left the file — fonts, data and engine are inside it')
  }
  if (errors.length) fail(`page errors: ${errors.slice(0, 3).join(' | ')}`)
  else console.log('✓ no page errors')
} finally {
  await browser.close()
}

if (process.exitCode) console.error('\n✗ the standalone package did not verify')
else console.log('\n✓ the standalone package works from file://, offline')
