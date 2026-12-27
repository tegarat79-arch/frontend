import { describe, expect, it } from 'vitest'
import { seedState } from '../../test/fixture.ts'
import { applyDelta, drift, resolveLoc, sanitiseCards, tickConditions } from '../engine.ts'
import {
  DEFAULT_MODEL,
  FREE_MODELS,
  KILO_BASE_URL,
  chatEndpoint,
  modelsEndpoint,
} from '../freeModels.ts'

const base = () => seedState('fa', 42)

describe('applyDelta', () => {
  it('never mutates the incoming state', () => {
    const state = base()
    const frozen = JSON.stringify(state)
    applyDelta(state, { vitals: { health: -10 } })
    expect(JSON.stringify(state)).toBe(frozen)
  })

  it('clamps vitals to 0..100', () => {
    const state = base()
    const hurt = applyDelta(state, { vitals: { health: -500, thirst: 500 } })
    expect(hurt.player.vitals.health).toBe(0)
    expect(hurt.player.vitals.thirst).toBe(100)
  })

  it('stacks quantities for known items and adds unknown ones', () => {
    const state = base()
    const next = applyDelta(state, {
      addItems: [
        {
          id: 'ration',
          name: { fa: 'بیسکویت', en: 'Ration' },
          qty: 2,
          category: 'food',
        },
        {
          id: 'gas-mask',
          name: { fa: 'ماسک', en: 'Gas mask' },
          qty: 1,
          category: 'tool',
          wear: 40,
        },
      ],
    })
    expect(next.inventory.find((item) => item.id === 'ration')?.qty).toBe(4)
    expect(next.inventory.find((item) => item.id === 'gas-mask')?.wear).toBe(40)
  })

  it('removes items at zero quantity', () => {
    const state = base()
    const next = applyDelta(state, { removeItems: [{ id: 'iodine', qty: 1 }] })
    expect(next.inventory.find((item) => item.id === 'iodine')).toBeUndefined()
  })

  it('ignores relations it does not know', () => {
    const state = base()
    const next = applyDelta(state, { relations: [{ id: 'ghost', stance: 40 }] })
    expect(next.relations).toHaveLength(state.relations.length)
    expect(next.relations.every((relation) => relation.id !== 'ghost')).toBe(true)
  })

  it('clamps relation values and keeps both axes independent', () => {
    const state = base()
    const next = applyDelta(state, { relations: [{ id: 'mira', stance: 900, trust: -900 }] })
    const mira = next.relations.find((relation) => relation.id === 'mira')
    expect(mira?.stance).toBe(100)
    expect(mira?.trust).toBe(-100)
  })

  it("patches an event's status and urgency without touching its neighbours", () => {
    const state = base()
    const next = applyDelta(state, { missions: [{ id: 'water-first', status: 'failed', urgency: 0 }] })
    const patched = next.missions.find((entry) => entry.id === 'water-first')
    expect(patched?.status).toBe('failed')
    expect(patched?.urgency).toBe(0)
    // An event the player never touched keeps whatever the world gave it.
    expect(next.missions.find((entry) => entry.id === 'the-bus')?.status).toBe(
      state.missions.find((entry) => entry.id === 'the-bus')?.status,
    )
  })

  it('adds a new event once and keeps it on replay', () => {
    const state = base()
    const added = applyDelta(state, {
      addMissions: [
        {
          id: 'smoke',
          kind: 'event',
          title: { fa: 'دود', en: 'Smoke' },
          summary: { fa: 'از شمال', en: 'From the north' },
          status: 'open',
          urgency: 2,
        },
      ],
    })
    const twice = applyDelta(added, {
      addMissions: [
        {
          id: 'smoke',
          kind: 'event',
          title: { fa: 'دود', en: 'Smoke' },
          summary: { fa: 'از شمال', en: 'From the north' },
          status: 'open',
          urgency: 2,
        },
      ],
    })
    expect(twice.missions.filter((mission) => mission.id === 'smoke')).toHaveLength(1)
  })

  it('replaces the action row only when cards are supplied', () => {
    const state = base()
    const kept = applyDelta(state, { vitals: { mind: -1 } })
    expect(kept.cards).toEqual(state.cards)

    const replaced = applyDelta(state, {
      cards: [
        {
          id: 'run',
          kind: 'move',
          title: { fa: 'بدو', en: 'Run' },
          description: { fa: 'بدو', en: 'Run' },
          prompt: { fa: 'می‌دوم', en: 'I run' },
        },
      ],
    })
    expect(replaced.cards).toHaveLength(1)
    expect(replaced.cards[0]?.id).toBe('run')
  })
})

describe('sanitiseCards', () => {
  it('drops duplicates and cards with no title', () => {
    const cards = sanitiseCards([
      { id: 'a', kind: 'do', title: { fa: 'الف', en: 'A' }, description: { fa: '', en: '' }, prompt: { fa: '', en: '' } } as never,
      { id: 'a', kind: 'do', title: { fa: 'ب', en: 'B' }, description: { fa: 'ب', en: 'B' }, prompt: { fa: 'ب', en: 'B' } } as never,
      { id: 'c', kind: 'do', title: { fa: '', en: '' }, description: { fa: '', en: '' }, prompt: { fa: '', en: '' } } as never,
    ])
    expect(cards).toHaveLength(1)
    expect(cards[0]?.title.en).toBe('A')
  })
})

describe('drift and ticks', () => {
  it('raises hunger and thirst and lowers stamina', () => {
    const state = base()
    const next = drift(state)
    expect(next.player.vitals.hunger).toBe(state.player.vitals.hunger + 2)
    expect(next.player.vitals.thirst).toBe(state.player.vitals.thirst + 3)
    expect(next.player.vitals.stamina).toBeLessThan(state.player.vitals.stamina)
  })

  it('expires temporary conditions', () => {
    const state = base()
    const oneTurn = applyDelta(state, {
      addConditions: [
        {
          id: 'shaky',
          title: { fa: 'لرزش', en: 'Shakes' },
          severity: 'info',
          turns: 1,
        },
      ],
    })
    expect(oneTurn.player.conditions.some((condition) => condition.id === 'shaky')).toBe(true)
    expect(tickConditions(oneTurn).player.conditions.some((c) => c.id === 'shaky')).toBe(false)
  })
})

describe('resolveLoc', () => {
  it('falls back across languages and tolerates undefined', () => {
    expect(resolveLoc({ fa: 'الف', en: 'A' }, 'fa')).toBe('الف')
    expect(resolveLoc(undefined, 'fa')).toBe('')
  })
})

describe('gateway endpoints', () => {
  it('builds chat and catalogue URLs from a bare base', () => {
    expect(chatEndpoint('https://api.kilo.ai/api/gateway')).toBe(
      'https://api.kilo.ai/api/gateway/chat/completions',
    )
    expect(modelsEndpoint('https://api.kilo.ai/api/gateway')).toBe(
      'https://api.kilo.ai/api/gateway/models',
    )
  })

  it('tolerates trailing slashes and a fully pasted endpoint', () => {
    expect(chatEndpoint('https://host/v1///')).toBe('https://host/v1/chat/completions')
    expect(chatEndpoint('https://host/v1/chat/completions')).toBe('https://host/v1/chat/completions')
    expect(modelsEndpoint('https://host/v1/models')).toBe('https://host/v1/models')
  })

  it('ships Nemotron 3.5 Super VL as the narrator', () => {
    // The player asked for this model by name. Its 1M context is the reason the full
    // prompt fits without the compact fallback; the caveat (its Persian sometimes
    // mixes in a foreign word) is written on the model's own row, not hidden here.
    // Solar Mini stays next in line, and the auto-router last.
    expect(DEFAULT_MODEL).toBe('nvidia/nemotron-3.5-super-vl:free')
    expect(FREE_MODELS[0]?.id).toBe(DEFAULT_MODEL)
    expect(FREE_MODELS.some((model) => model.id === DEFAULT_MODEL)).toBe(true)
    expect(KILO_BASE_URL).toBe('https://api.kilo.ai/api/gateway')
  })
})
