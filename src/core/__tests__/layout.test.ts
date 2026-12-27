import { afterEach, describe, expect, it } from 'vitest'
import {
  RAIL_MAX,
  RAIL_MIN,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  clampWidth,
  defaultLayout,
  loadLayout,
  normaliseLayout,
  saveLayout,
} from '../layout.ts'

const realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value)),
  }
}

afterEach(() => {
  if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage)
})

function install() {
  const store = memoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
  return store
}

describe('layout', () => {
  it('keeps a dragged column inside its own limits', () => {
    expect(clampWidth(10, SIDEBAR_MIN, SIDEBAR_MAX)).toBe(SIDEBAR_MIN)
    expect(clampWidth(9999, SIDEBAR_MIN, SIDEBAR_MAX)).toBe(SIDEBAR_MAX)
    expect(clampWidth(311.6, SIDEBAR_MIN, SIDEBAR_MAX)).toBe(312)
    expect(clampWidth(Number.NaN, RAIL_MIN, RAIL_MAX)).toBe(RAIL_MIN)
  })

  it('fills in whatever a stored layout is missing', () => {
    expect(normaliseLayout({ sidebar: 240 })).toEqual({
      ...defaultLayout,
      sidebar: 240,
    })
    expect(normaliseLayout({ sidebar: 5000, rail: 10 }).sidebar).toBe(SIDEBAR_MAX)
    expect(normaliseLayout({ sidebar: 5000, rail: 10 }).rail).toBe(RAIL_MIN)
  })

  it('remembers closed panels and widths across a reload', () => {
    install()
    expect(loadLayout()).toEqual(defaultLayout)
    const saved = normaliseLayout({ sidebar: 300, rail: 380, sidebarOpen: false, railOpen: true })
    saveLayout(saved)
    expect(loadLayout()).toEqual(saved)
  })

  it('survives a store that refuses to work', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: () => {
          throw new Error('blocked')
        },
        setItem: () => {
          throw new Error('blocked')
        },
      },
      configurable: true,
    })
    expect(loadLayout()).toEqual(defaultLayout)
    expect(() => saveLayout(defaultLayout)).not.toThrow()
  })
})
