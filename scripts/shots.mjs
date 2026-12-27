/**
 * Screenshots of the real app, taken in a real browser.
 *
 *   node scripts/shots.mjs
 *
 * Uses the Chromium binary that ships inside `@sparticuz/chromium` (no download
 * from a CDN), drives the dev server at :5173, and plays a few turns so the shots
 * show a session rather than an empty state. Output: docs/shots/*.png
 */

import { mkdirSync } from 'node:fs'
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'

const BASE = process.env.RAVI_URL ?? 'http://127.0.0.1:5173/'
const OUT = 'docs/shots'
mkdirSync(OUT, { recursive: true })

const lantern = {
  name: 'سارا',
  temperament: 'آرام حرف می‌زند و دیر عصبانی می‌شود؛ وقتی دروغ می‌گوید بیشتر توضیح می‌دهد.',
  looks: 'لاغر، قد متوسط، جای سوختگی روی ساعد راست.',
  past: 'دو سال در انبار غربی کار می‌کرد تا وقتی فهرست عوض شد.',
  context: 'برای پیدا کردن برادرش آمده و یک شب بیشتر وقت ندارد.',
  start: 'سه شب است در زیرزمین متروک ایستگاه شرقی پنهان شده‌ام.',
  want: 'یک قوطی آب تمیز و یک شب بی‌صدای دیگر.',
}

const turns = [
  'به صداها گوش می‌دهم؛ از کدام سمت می‌آید؟',
  'رو به مرد می‌گویم: «دیشب کجا بودی؟»',
  'به آن مرد که کنار بشکه ایستاده نگاه می‌کنم.',
]

async function waitFor(page, selector, timeout = 20000) {
  await page.waitForSelector(selector, { timeout })
}

async function playTurn(page, text) {
  const before = await page.$$eval('.thread .turn--narrator', (nodes) => nodes.length)
  await page.click('.composer__field textarea')
  await page.type('.composer__field textarea', text, { delay: 2 })
  await page.keyboard.press('Enter')
  await page.waitForFunction(
    (count) => document.querySelectorAll('.thread .turn--narrator').length >= count,
    { timeout: 25000 },
    before + 1,
  )
  await new Promise((resolve) => setTimeout(resolve, 500))
}

async function shoot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
  console.log(`✓ ${name}`)
}

const browser = await puppeteer.launch({
  args: [...chromium.args, '--no-sandbox', '--font-render-hinting=none', '--lang=fa'],
  defaultViewport: { width: 1440, height: 940, deviceScaleFactor: 2 },
  executablePath: await chromium.executablePath(),
  headless: true,
})

try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error('page error:', error.message))

  // 1 — the origin form, as a new session opens
  await page.goto(BASE, { waitUntil: 'networkidle2' })
  await waitFor(page, '.origin')
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle2' })
  await waitFor(page, '.origin__panel')
  await page.type('.origin__field[data-field="name"] input', lantern.name)
  await page.type('.origin__field[data-field="temperament"] textarea', lantern.temperament)
  await page.type('.origin__field[data-field="looks"] textarea', lantern.looks)
  await page.type('.origin__field[data-field="past"] textarea', lantern.past)
  await page.type('.origin__field[data-field="context"] textarea', lantern.context)
  await page.type('.origin__field[data-field="start"] textarea', lantern.start)
  await page.type('.origin__field[data-field="want"] textarea', lantern.want)
  // Typing scrolls the panel; the shot is the top of the form, where the title and
  // the first fields are, not wherever the last textarea happened to be.
  await page.evaluate(() => {
    const panel = document.querySelector('.origin__panel')
    if (panel) panel.scrollTop = 0
  })
  await new Promise((resolve) => setTimeout(resolve, 200))
  await shoot(page, '01-origin-fa')

  // 1b — the bottom of the form: the blanks the narrator is allowed to fill
  await page.evaluate(() => {
    const panel = document.querySelector('.origin__panel')
    if (panel) panel.scrollTop = panel.scrollHeight
  })
  await new Promise((resolve) => setTimeout(resolve, 300))
  await shoot(page, '01b-origin-blank-fa')
  await page.evaluate(() => {
    const panel = document.querySelector('.origin__panel')
    if (panel) panel.scrollTop = 0
  })

  // 2 — the session, after three played turns
  await page.click('.origin__start')
  await waitFor(page, '.composer__field textarea')
  for (const turn of turns) await playTurn(page, turn)
  await shoot(page, '02-scene-fa')

  // 3 — a card's description on hover
  // Headless reports `hover: none`, so open the description by focusing the card
  // the way a keyboard player would.
  await page.focus('.action__button')
  await new Promise((resolve) => setTimeout(resolve, 400))
  await shoot(page, '03-cards-fa')

  // 3b — a rail event's description, opened where it belongs: in the list
  await page.evaluate(() => {
    const first = document.querySelector('.col--rail .thread-item__button')
    first?.focus()
  })
  await new Promise((resolve) => setTimeout(resolve, 400))
  await shoot(page, '03b-rail-reveal-fa')
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await new Promise((resolve) => setTimeout(resolve, 200))

  // 4 — the mind sheet (graph, ledger, cast, rhythm)
  await page.evaluate(() => {
    document
      .querySelector('.composer .pill[data-pill="mind"]')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  await shoot(page, '04-mind-fa')
  await page.keyboard.press('Escape')
  await new Promise((resolve) => setTimeout(resolve, 300))

  // 5 — inventory
  await page.evaluate(() => {
    const pills = [...document.querySelectorAll('.composer .pill')]
    pills[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  await shoot(page, '05-inventory-fa')
  await page.keyboard.press('Escape')
  await new Promise((resolve) => setTimeout(resolve, 300))

  // 5b — the status sheet: a body described in words, never a bar
  await page.evaluate(() => {
    document
      .querySelector('.composer .pill[data-pill="status"]')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 500))
  await shoot(page, '05b-status-fa')

  // 5b2 — the competences section (0–20 behind the scenes, words on screen)
  await page.evaluate(() => {
    const heading = [...document.querySelectorAll('.status__heading')].find((node) =>
      node.textContent?.includes('توانایی‌ها'),
    )
    heading?.scrollIntoView({ block: 'start' })
  })
  await new Promise((resolve) => setTimeout(resolve, 400))
  await shoot(page, '05b2-competence-fa')

  // 5c — the places tab of the same sheet
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.tabbar__button')]
    tabs.at(-1)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 400))
  await shoot(page, '05c-places-fa')
  await page.keyboard.press('Escape')
  await new Promise((resolve) => setTimeout(resolve, 300))

  // 5d — the shelf: start a second conversation and come back to the first
  await page.evaluate(() => {
    document.querySelector('.sidebar__new')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 900))
  await page.evaluate(() => {
    const sessions = [...document.querySelectorAll('.session')]
    sessions.at(-1)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 900))
  await shoot(page, '05d-sessions-fa')

  // 5e — the settings sheet: route, connection test, key handling
  await page.evaluate(() => {
    document.querySelector('.sidebar [data-settings]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 700))
  await shoot(page, '05e-settings-fa')

  // 5f — `?demo=1`: one real turn, taken for the screenshot, with the source of
  // that turn written on the page instead of hidden in a tooltip.
  const demo = await browser.newPage()
  await demo.setViewport({ width: 1440, height: 940, deviceScaleFactor: 1 })
  await demo.goto(`${BASE}?demo=1`, { waitUntil: 'load' })
  await demo
    .waitForFunction(() => {
      const node = document.querySelector('.demo-verdict')
      return node && node.getAttribute('data-source') !== 'pending'
    }, { timeout: 30_000 })
    .catch(() => console.warn('! demo turn did not settle in time'))
  await new Promise((resolve) => setTimeout(resolve, 600))
  await demo.screenshot({ path: `${OUT}/10-demo-fa.png` })
  console.log('✓ 10-demo-fa')
  await demo.close()
  await page.keyboard.press('Escape')
  await new Promise((resolve) => setTimeout(resolve, 300))

  // 6 — the same session in English
  await page.evaluate(() => {
    const toggle = [...document.querySelectorAll('.langtoggle button')].find((button) =>
      button.textContent?.includes('EN'),
    )
    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  await shoot(page, '06-scene-en')

  // 7 — phone width, Persian
  await page.evaluate(() => {
    const toggle = [...document.querySelectorAll('.langtoggle button')].find((button) =>
      button.textContent?.includes('فا'),
    )
    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  // Width only: `isMobile` makes Chromium reload the page for emulation, and a
  // reload is a new session now that the app no longer restores the last one.
  await page.setViewport({ width: 420, height: 880, deviceScaleFactor: 2 })
  await new Promise((resolve) => setTimeout(resolve, 600))
  await shoot(page, '07-mobile-fa')

  // 8 — on a phone the rail lives behind a pill, so open it
  await page.evaluate(() => {
    document
      .querySelector('.composer .pill[data-pill="missions"]')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  await shoot(page, '08-missions-mobile')
} finally {
  await browser.close()
}
