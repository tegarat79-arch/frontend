/**
 * The shape of the window: how wide the two side columns are, and whether they
 * are open at all.
 *
 * A chat client's sidebar is a tool, not a frame: it should be as wide as the
 * titles need today, and gone when the story needs the room. Widths are stored per
 * browser, not per session, because "how much room does my list need" is a fact
 * about the person, not about the run.
 */

export interface Layout {
  /** Left column, in pixels. */
  sidebar: number
  /** Right column, in pixels. */
  rail: number
  sidebarOpen: boolean
  railOpen: boolean
}

export const SIDEBAR_MIN = 200
export const SIDEBAR_MAX = 420
export const RAIL_MIN = 220
export const RAIL_MAX = 480

export const defaultLayout: Layout = {
  sidebar: 268,
  rail: 300,
  sidebarOpen: true,
  railOpen: true,
}

const KEY = 'ravi.layout.v1'

export function clampWidth(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, Math.round(value)))
}

export function normaliseLayout(raw: Partial<Layout> | undefined): Layout {
  return {
    sidebar: clampWidth(raw?.sidebar ?? defaultLayout.sidebar, SIDEBAR_MIN, SIDEBAR_MAX),
    rail: clampWidth(raw?.rail ?? defaultLayout.rail, RAIL_MIN, RAIL_MAX),
    sidebarOpen: raw?.sidebarOpen ?? defaultLayout.sidebarOpen,
    railOpen: raw?.railOpen ?? defaultLayout.railOpen,
  }
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

export function loadLayout(): Layout {
  const store = storage()
  if (!store) return defaultLayout
  try {
    const raw = store.getItem(KEY)
    if (!raw) return defaultLayout
    return normaliseLayout(JSON.parse(raw) as Partial<Layout>)
  } catch {
    return defaultLayout
  }
}

export function saveLayout(layout: Layout): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(layout))
  } catch {
    // A full or private-mode store is not a reason to lose the layout in memory.
  }
}
