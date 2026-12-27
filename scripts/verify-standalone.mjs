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
 * It also asserts the promise this build rests on:
 *   · **no narrator, no story.** With the gateway unreachable the page must not
 *     print a scene, a paragraph or a "local voice". It says the narrator is not
 *     connected, offers to try again, and stays empty — anything else is the
 *     hard-coded fallback coming back in through a window.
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
  // The routes the app may try on its own (src/core/providers.ts). Everything else —
  // a font, a script, a tracker — is what this test is looking for.
  const PROVIDERS = [
    'https://api.kilo.ai/',
    'https://text.pollinations.ai/',
    'https://openrouter.ai/',
    'https://generativelanguage.googleapis.com/',
    'https://api.groq.com/',
  ]
  page.on('request', (request) => {
    const url = request.url()
    const local = url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')
    if (url.startsWith(GATEWAY)) probes.push(url)
    else if (PROVIDERS.some((host) => url.startsWith(host))) probes.push(url)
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
  console.log('✓ a session opens')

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
  if (badge.mode === 'offline' && /وصل نیست|not connected|offline/i.test(badge.text)) {
    console.log(`✓ the badge is honest after the cut probe: ${badge.text}`)
    console.log(`  (${badge.title})`)
  } else {
    fail(`the badge claims a model after a failed probe: ${badge.mode} / ${badge.text}`)
  }

  // The dead end: a reason and two buttons, not a paragraph of invention.
  await page.waitForFunction(() => Boolean(document.querySelector('.notice--offline')), { timeout: 20_000 })
  const deadEnd = await page.evaluate(() => ({
    notice: document.querySelector('.notice--offline')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    narrators: document.querySelectorAll('.thread .turn--narrator').length,
    thread: document.querySelector('.thread')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
  }))
  if (deadEnd.narrators > 0) fail(`a scene was printed with no narrator: ${deadEnd.thread.slice(0, 140)}`)
  else console.log('✓ no scene was written without a narrator')
  if (!/اتصال|narrator|راوی/i.test(deadEnd.notice)) fail('the page did not explain that the narrator is unreachable')
  else console.log('✓ it says the narrator is not connected')
  if (!(await page.$('.notice--offline .button'))) fail('no way to try again from the dead end')
  else console.log('✓ there is a retry button')

  // And a typed action must not become prose either.
  await page.click('.composer__field textarea')
  await page.type('.composer__field textarea', 'به اطراف نگاه می‌کنم.', { delay: 1 })
  await page.keyboard.press('Enter')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  const typed = await page.$$eval('.thread .turn--narrator', (nodes) => nodes.length)
  if (typed > 0) fail('a typed action produced prose without a narrator')
  else console.log('✓ a typed action writes nothing while the narrator is down')

  // A collapsed column must leave a control that brings it back. Closing a panel
  // you cannot reopen is a trap, and the last build shipped exactly that.
  const collapse = async (selector) => {
    await page.evaluate((sel) => {
      document.querySelector(sel)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }, selector)
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  const present = (selector) => page.evaluate((sel) => Boolean(document.querySelector(sel)), selector)

  await collapse('.sidebar__collapse')
  if (await present('.sidebar')) fail('the left column did not collapse')
  else if (!(await present('.sidebar-reopen'))) fail('the left column collapsed with no way to reopen it')
  else {
    await collapse('.sidebar-reopen')
    if (!(await present('.sidebar'))) fail('the reopen control did not bring the left column back')
    else console.log('✓ the left column collapses and comes back')
  }

  await collapse('.col--rail .iconbutton')
  if (await present('.col--rail')) fail('the right rail did not collapse')
  else if (!(await present('.rail-reopen'))) fail('the right rail collapsed with no way to reopen it')
  else {
    await collapse('.rail-reopen')
    if (!(await present('.col--rail'))) fail('the rail reopen control did not bring it back')
    else console.log('✓ the right rail collapses and comes back')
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
