/**
 * A render smoke test that runs in Node (no browser) with `react-dom/server`.
 *
 * It is not a visual test: it proves the whole tree mounts without throwing and
 * that the four surfaces the brief asks for are actually in the output — the
 * narrator thread, the mission rail, the action-card row and the two footer
 * buttons. Strings are taken from the same source of truth the UI uses (the seed
 * state and the dictionaries) rather than retyped here, so a wording change does
 * not produce a false failure.
 */

import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { freshState } from '../../core/content.ts'
import { seedState } from '../../test/fixture.ts'
import { applyOrigin, makeOrigin } from '../../core/origin.ts'
import { resolveLoc } from '../../core/engine.ts'
import { dicts } from '../../core/i18n.ts'
import { App } from '../App.tsx'
import { InventoryPanel } from '../InventoryPanel.tsx'
import { MindSheet } from '../MindSheet.tsx'
import { OriginSheet } from '../OriginSheet.tsx'
import { StatusPanel } from '../StatusPanel.tsx'

const fa = dicts.fa
const state = seedState('fa', 1)
// The app draws its opening from a seed, so the render test pins one and compares
// against the same draw — otherwise it would be asserting the canonical scenario
// while the app was showing a different room.
const composed = freshState('fa', 1)
const appHtml = renderToString(<App seed={1} />)

describe('<App />', () => {
  it('describes competences in words, and never in figures', () => {
    const sheet = renderToString(<StatusPanel state={state} lang="fa" />)
    expect(sheet).toContain(fa.competence)
    expect(sheet).toContain(fa.traitBody)
    // Slice the competence section only: the directory below it prints a bond
    // score, which is the one figure the brief allows.
    const start = sheet.indexOf(fa.competence)
    const end = sheet.indexOf(fa.conditions, start)
    const competence = sheet.slice(start, end > start ? end : undefined)
    // Tags carry digits (`h4`); what the player reads must not.
    const words = competence.replace(/<[^>]+>/g, ' ')
    expect(words).not.toMatch(/\d|[۰-۹]/)
    // A trade that was actually trained gets its own group on the sheet.
    const trained = applyOrigin(
      seedState('fa', 3),
      makeOrigin({ name: 'سارا', temperament: 'آرام', looks: 'لاغر', past: 'مهندس سازه', context: '' }, 1),
    )
    const withTrade = renderToString(<StatusPanel state={trained} lang="fa" />)
    expect(withTrade).toContain(fa.traitHands)
    expect(withTrade).toContain('کار سازه')
  })

  it('opens on an empty page with the narrator’s situation, not a scripted scene', () => {
    expect(appHtml).toContain('class="thread"')
    // Nothing was written by the build: no prose, no narrator turn.
    expect(composed.log).toHaveLength(0)
    expect(appHtml).not.toContain('turn--narrator')
    // The place and the hour the seed drew are still on the page, because that is
    // what the narrator is being asked to write from.
    expect(appHtml).toContain(resolveLoc(composed.scene.place, 'fa'))
    expect(appHtml).toContain(composed.scene.time)
  })

  it('starts where the seed says, not where every other run starts', () => {
    // Two different seeds must not open in the same place at the same hour: the
    // situation varies even though the paragraph is written fresh each time.
    const other = freshState('fa', 97531)
    expect(other.opening === composed.opening && other.scene.place.fa === composed.scene.place.fa).toBe(
      false,
    )
    const otherHtml = renderToString(<App seed={97531} />)
    expect(otherHtml).toContain(resolveLoc(other.scene.place, 'fa'))
  })

  it('renders the rail as one list of events, with no objectives section', () => {
    // The quest list is gone on purpose: the world runs its own events and the
    // player is not handed a to-do list.
    expect(appHtml).not.toContain(fa.missions)
    expect(appHtml).toContain(fa.events)
    for (const event of composed.missions) {
      expect(event.kind).toBe('event')
      expect(appHtml).toContain(resolveLoc(event.title, 'fa'))
    }
    expect(appHtml.match(/class="urgency"/g)?.length).toBe(composed.missions.length)
  })

  it('renders the action cards above the composer, one per card', () => {
    expect(appHtml).toContain('class="actions__row"')
    for (const card of composed.cards) {
      expect(appHtml).toContain(resolveLoc(card.title, 'fa'))
    }
    expect(appHtml.match(/class="action" /g)?.length).toBe(composed.cards.length)
  })

  it('renders the inventory, status and mind entries below the composer', () => {
    expect(appHtml).toContain('class="composer"')
    expect(appHtml).toContain(fa.inventory)
    expect(appHtml).toContain(fa.status)
    expect(appHtml).toContain(fa.mindButton)
    // The model's state lives in one place (the sidebar foot), not twice.
    expect(appHtml.match(/sidebar__model/g)?.length).toBe(1)
  })

  it('renders the scene header right-to-left with the scene chips', () => {
    expect(appHtml).toContain('dir="rtl"')
    expect(appHtml).toContain(fa.day)
    expect(appHtml).toContain(fa.threat)
    expect(appHtml).toContain(composed.scene.time)
  })
})

describe('sheets', () => {
  it('describes the body and the relations in words, never in numbers', () => {
    const status = renderToString(<StatusPanel state={state} lang="fa" />)
    // No bars, no percentages: a body is described, not measured.
    expect(status).not.toContain('role="meter"')
    expect(status).not.toMatch(/\d+\s*\/\s*100/)
    expect(status).toContain('body__value')
    expect(status).toContain(fa.health)
    for (const relation of state.relations) {
      expect(status).toContain(resolveLoc(relation.name, 'fa'))
    }
    expect(status).toContain(resolveLoc(state.player.conditions[0]!.title, 'fa'))
  })

  it('describes each item from what has actually been checked', () => {
    const inventory = renderToString(<InventoryPanel items={state.inventory} lang="fa" />)
    expect(inventory).toContain('inventory__group')
    expect(inventory).toContain(resolveLoc(state.inventory[1]!.name, 'fa'))
    // The unchecked rifle is stated as unknown, and nothing is a number.
    expect(inventory).toContain('inventory__state')
    expect(inventory).toContain('data-band="unseen"')
    expect(inventory).not.toContain('inventory__condition')
  })

  it('asks who the player is once, with a free starting point and room to leave blanks', () => {
    const html = renderToString(<OriginSheet lang="fa" onStart={() => {}} onSkip={() => {}} />)
    for (const key of [
      'originName',
      'originTemperament',
      'originLooks',
      'originPast',
      'originContext',
      'originStartPoint',
      'originWant',
      'originFear',
      'originKeepsake',
    ] as const) {
      expect(appHtml).toContain(fa[key])
    }
    expect(appHtml).toContain(fa.originStart)
    expect(appHtml).toContain(fa.originSkip)
    expect(appHtml).toContain('origin__field')
    expect(appHtml).toContain(fa.originBlankNote)
    expect(html.match(/<textarea/g)?.length).toBe(8)
  })

  it('draws the scene graph, ledger and cast in the mind sheet', () => {
    const mind = renderToString(
      <MindSheet state={state} lang="fa" channel="scene" onChannel={() => {}} onHighlight={() => {}} />,
    )
    expect(mind).toContain('class="graph"')
    expect(mind).toContain('graph__edges')
    expect(mind).toContain(fa.mindToggle)
    expect(mind).toContain(fa.cast)
    expect(mind).toContain(resolveLoc(state.characters[0]!.name, 'fa'))
    expect(mind).toContain(fa.agenda)
    expect(mind).toContain(resolveLoc(state.facts[0]!.text, 'fa').slice(0, 20))
    expect(mind).toContain('cast__agenda-track')
    // The director's reading of the situation, and what the player did to Mira.
    expect(mind).toContain(fa.rhythm)
    expect(mind).toContain(fa.tension)
    expect(mind).toContain('class="rhythm__meter"')
    expect(mind).toContain(fa.bond)
  })

  it('renders the English surface when asked', () => {
    const en = renderToString(<StatusPanel state={seedState('en', 1)} lang="en" />)
    expect(en).toContain(dicts.en.health)
    expect(en).toContain('Mira')
  })
})
