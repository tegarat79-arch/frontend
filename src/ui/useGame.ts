/**
 * The browser-side game loop: one state object, one turn at a time, and a
 * visible answer to the question "where did this narration come from?".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveLoc } from '../core/engine.ts'
import {
  deleteSession,
  exportSessions,
  freshGame,
  importSessions,
  loadIndex,
  loadSettings,
  newSessionId,
  readSession,
  saveSettings,
  writeSession,
  type ProviderSettings,
  type SessionMeta,
} from '../core/persistence.ts'
import {
  createDirectTransport,
  createProxyTransport,
  lookupViaProxy,
  probeDirect,
  probeNarrator,
} from '../core/transport.ts'
import { fallbackRoutes } from '../core/providers.ts'
import { fallbackModel } from '../core/freeModels.ts'
import { openScene } from '../core/opening.ts'
import { applyOrigin } from '../core/origin.ts'
import { runTurn } from '../core/turn.ts'
import type { ActionCard, Channel, GameState, Lang, Mission, Origin } from '../core/types.ts'

export type Health = {
  mode: 'model' | 'offline'
  provider?: string
  model?: string
  detail?: string
}

/**
 * `?demo=1` — one real turn, taken for you, on a fresh opening.
 *
 * It exists so the narration can be checked from outside: a screenshot, a
 * preview, a person who does not want to read a form first. It always starts a
 * new session: a demo that resumes someone's saved run, or that skips itself
 * because that run already has a player turn, demos nothing.
 */
const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1'

function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'fa'
  return navigator.language?.toLowerCase().startsWith('fa') ? 'fa' : 'fa'
}

export interface GameApi {
  state: GameState
  lang: Lang
  busy: boolean
  error?: string
  lastSource?: 'model' | 'offline'
  /** How long the last turn took, wall clock. */
  lastMs?: number
  /** A session with no prose yet, waiting for the narrator to open it. */
  opening: boolean
  /** `?demo=1` is on: the UI shows where the last turn came from. */
  demo: boolean
  /** The first health probe has answered. */
  probed: boolean
  /** The narrator failed on the last turn; the reason is here, not a story. */
  lastFallback?: string
  health: Health
  settings: ProviderSettings
  channel: Channel
  setChannel: (channel: Channel) => void
  send: (input: string, card?: ActionCard) => Promise<void>
  retry: () => Promise<void>
  restart: () => void
  /** The origin form is open: shown once, at the start of a new session. */
  originOpen: boolean
  startOrigin: (origin: Origin) => void
  skipOrigin: () => void
  setLang: (lang: Lang) => void
  updateSettings: (settings: ProviderSettings) => void
  missionPrompt: (mission: Mission) => string
  /** The shelf: every run this browser knows about. */
  sessions: SessionMeta[]
  sessionId: string
  /** Download every saved run as one JSON file; returns how many were written. */
  exportRuns: () => number
  /** Read that file back; existing newer runs win. */
  importRuns: (file: File) => Promise<{ imported: number; skipped: number }>
  openSession: (id: string) => void
  newSession: () => void
  removeSession: (id: string) => void
}

/**
 * `seed` exists so a run can be reproduced (a shared link, a test): the opening a
 * player gets is drawn from it, and drawing the same number twice must give the
 * same first scene.
 */
export function useGame(seed?: number): GameApi {
  const [lang, setLangState] = useState<Lang>(detectLang)
  /**
   * Boot: a clean page every time.
   *
   * The first thing this app did on a reload was restore the newest run and drop
   * the player into a thread they had not opened — hundreds of words of a story
   * they no longer recognised. The shelf still remembers everything; opening one
   * of those runs is now a click in the sidebar, never something the page does to
   * you. `?demo=1` keeps its seeded run for the screenshots.
   */
  const boot = useMemo(() => {
    return { id: newSessionId(), saved: undefined, sessions: loadIndex() }
  }, [])
  const [sessionId, setSessionId] = useState(boot.id)
  const [sessions, setSessions] = useState<SessionMeta[]>(boot.sessions)
  const [state, setState] = useState<GameState>(boot.saved ?? freshGame(detectLang(), seed))
  const demo = DEMO
  const [originOpen, setOriginOpen] = useState(() => (demo ? false : !boot.saved))
  const [busy, setBusy] = useState(false)
  /** A session with no prose yet, waiting on the narrator to open it. */
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [lastSource, setLastSource] = useState<'model' | 'offline' | undefined>()
  const [lastMs, setLastMs] = useState<number | undefined>()
  const [lastFallback, setLastFallback] = useState<string | undefined>()
  const [health, setHealth] = useState<Health>({ mode: 'offline' })
  /** Has the first probe finished? `offline` before that is a guess, not a fact. */
  const [probed, setProbed] = useState(false)
  const [settings, setSettings] = useState<ProviderSettings>(loadSettings)
  const [channel, setChannel] = useState<Channel>('scene')
  const lastAttempt = useRef<{ input: string; card?: ActionCard } | undefined>(undefined)

  // The badge and the behaviour share one answer. When the gateway is down the
  // engine narrates offline immediately instead of holding the player for the
  // length of a request that is going to fail; the probe retries, so a gateway
  // that comes back is picked up without a reload.
  /**
   * Which door the narrator uses.
   *
   * 1. direct mode — ask the gateway itself;
   * 2. proxy mode — ask our own /api/health, which is what the dev server offers;
   * 3. if the proxy is not there (any static host: Pages, file://, a CDN) and
   *    autoDirect is on, ask the gateway directly and *stay* there. The published
   *    build has no server, and "offline" was the wrong answer to that.
   */
  useEffect(() => {
    let cancelled = false

    const settle = (result: Health) => {
      if (cancelled) return
      setProbed(true)
      setHealth((previous) =>
        previous.mode === 'model' && result.mode === 'offline' && !result.detail ? previous : result,
      )
    }

    /**
     * Keep the settings that made a direct probe succeed: the route, and the
     * model the gateway actually listed. Otherwise the next reload asks for a
     * model id the catalogue may have dropped since.
     */
    const adopt = (result: Health & { baseUrl?: string }) => {
      if (result.mode !== 'model') return
      // Keep the road that actually answered, not just the model: on a static host
      // the first provider may be blocked, and the turn must not re-discover that.
      if (
        settings.mode === 'direct' &&
        (!result.model || result.model === settings.model) &&
        (!result.baseUrl || result.baseUrl === settings.baseUrl)
      ) {
        return
      }
      setSettings((current) => {
        const next: ProviderSettings = {
          ...current,
          mode: 'direct',
          ...(result.baseUrl ? { baseUrl: result.baseUrl } : {}),
          ...(result.model ? { model: result.model } : {}),
        }
        saveSettings(next)
        return next
      })
    }

    const probe = async () => {
      if (settings.mode === 'direct') {
        const direct = await probeDirect(settings, 9_000, fallbackRoutes(settings))
        adopt(direct)
        settle(direct)
        return
      }
      const proxied = await probeNarrator()
      if (proxied.mode === 'model') {
        settle(proxied)
        return
      }
      if (settings.autoDirect !== false) {
        const direct = await probeDirect(settings, 9_000, fallbackRoutes(settings))
        if (direct.mode === 'model') {
          // Persist the switch: the next reload should not spend a round trip
          // discovering that this host has no API.
          adopt(direct)
          settle(direct)
          return
        }
        settle({ ...direct, detail: direct.detail ?? proxied.detail })
        return
      }
      settle(proxied)
    }

    void probe()
    const timer = setInterval(() => void probe(), 45_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [settings.mode, settings.baseUrl, settings.model, settings.apiKey, settings.autoDirect, settings])

  // Every turn writes the session it belongs to, and refreshes the shelf entry so
  // the sidebar can say where that run currently is.
  useEffect(() => {
    // A demo is a visit, not a run: it does not belong on the player's shelf.
    if (DEMO) return
    // A form that has not produced a paragraph is not a conversation yet; writing
    // it would put an empty row in the sidebar the moment the page loads.
    if (state.log.length === 0) return
    writeSession(sessionId, { ...state, lang })
    setSessions(loadIndex())
  }, [state, lang, sessionId])

  const transport = useMemo(() => {
    if (settings.mode === 'direct') return createDirectTransport(settings)
    return createProxyTransport()
  }, [settings])

  /**
   * Opening a session is a narrator turn too.
   *
   * A session starts with an empty page and a brief; the first paragraph comes
   * from the model. If it cannot be reached, the page stays empty and says so —
   * the alternative was five authored openings that read like atmosphere the
   * first time and like a hard-coded story the second.
   */
  const openedFor = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (state.log.length > 0 || originOpen) return
    if (!probed || health.mode !== 'model') return
    if (openedFor.current === sessionId) return
    // Claim the session before awaiting: React re-runs effects (and StrictMode
    // runs them twice), and two openings would mean two paragraphs.
    openedFor.current = sessionId
    setOpening(true)
    setError(undefined)
    openScene(state, {
      transport,
      // A reply that came back in English is worth one ask to another model, and only
      // direct mode can aim at one; the proxy owns its own narrator.
      ...(settings.mode === 'direct' ? { fallbackModel: fallbackModel(settings.model) } : {}),
    })
      .then((next) => {
        setState(next)
        setLastSource('model')
        setError(undefined)
      })
      .catch((failure: unknown) => {
        const message = failure instanceof Error ? failure.message : 'the narrator did not answer'
        setError(message)
        setHealth({ mode: 'offline', detail: message })
        // Allow another attempt once the route is healthy again.
        openedFor.current = undefined
      })
      .finally(() => setOpening(false))
  }, [state, originOpen, probed, health.mode, sessionId, transport])

  const send = useCallback(
    async (input: string, card?: ActionCard) => {
      const trimmed = input.trim()
      if (!trimmed || busy) return
      setBusy(true)
      setError(undefined)
      lastAttempt.current = { input: trimmed, ...(card ? { card } : {}) }
      try {
        // The research desk answers beside the scene: a lookup lands on the
        // state for the next turn, never inside this one.
        // There is no local narrator to fall back on: if the gateway does not
        // answer, the turn is not written and the player is told why.
        const startedAt = performance.now()
        const outcome = await runTurn(state, trimmed, card, {
          transport,
          channel,
          research: lookupViaProxy,
          ...(settings.mode === 'direct' ? { fallbackModel: fallbackModel(settings.model) } : {}),
        })
        setState(outcome.state)
        setLastSource(outcome.result.source)
        setLastMs(Math.round(performance.now() - startedAt))
        setError(undefined)
        setHealth({ mode: 'model', ...(outcome.result.model ? { model: outcome.result.model } : {}) })
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : 'turn failed'
        setError(message)
        // A narrator that failed mid-session is a fact, not a secret.
        setHealth({ mode: 'offline', detail: message })
      } finally {
        setBusy(false)
      }
    },
    [busy, state, transport, channel],
  )

  /**
   * Try again — whatever "again" means where the player is standing.
   *
   * With no prose on the page there is nothing to repeat: the retry is the
   * opening. Mid-session it repeats the last action. Either way the failure is
   * cleared first, so the probe can bring the badge back.
   */
  /** Ask the route again, outside the 45-second tick. */
  const reprobe = useCallback(async () => {
    const proxied = settings.mode === 'proxy' ? await probeNarrator() : undefined
    const answer = proxied?.mode === 'model' ? proxied : await probeDirect(settings)
    setHealth(answer)
    setProbed(true)
    return answer
  }, [settings])

  const retry = useCallback(async () => {
    setError(undefined)
    const answer = await reprobe()
    const attempt = lastAttempt.current
    if (answer.mode === 'model' && attempt) await send(attempt.input, attempt.card)
  }, [send, reprobe])

  const startOrigin = useCallback(
    (origin: Origin) => {
      setState((previous) => applyOrigin(previous, origin))
      setOriginOpen(false)
    },
    [],
  )

  const skipOrigin = useCallback(() => setOriginOpen(false), [])

  const demoTaken = useRef(false)
  useEffect(() => {
    // Wait for the probe: the demo exists to show what the narrator does, and a
    // turn taken before the route is known shows the wrong thing.
    if (!demo || demoTaken.current || busy || !probed) return
    if (state.log.some((entry) => entry.role === 'player')) return
    demoTaken.current = true
    const pool = [
      'بی‌حرکت می‌مانم و گوش می‌دهم؛ بعد آرام دو قدم به سمت در برمی‌دارم.',
      'آستینم را بالا می‌زنم و به آنچه جلوی دستم است دست می‌زنم: سرد است یا گرم؟',
      'به کسی که آن‌جاست سلام می‌کنم و اسمم را می‌گویم، بی‌آنکه نزدیک شوم.',
      'چراغ را کم می‌کنم و به سایه‌ها نگاه می‌کنم؛ چیزی که حرکت کرد کدام طرف رفت؟',
      'دستم را در جیبم می‌برم و همان چیزی را که دیشب گذاشتم بیرون می‌آورم.',
    ]
    const action = pool[Math.abs(state.seed) % pool.length] as string
    void send(action)
  }, [demo, busy, probed, state.log, state.seed, send])

  // "New" is a new session, not an erasure: the old run stays on the shelf with
  // its own saves, which is the whole difference between a chat client and a toy.
  const freshRun = useCallback(
    (id: string) => {
      setSessionId(id)
      setState(freshGame(lang, seed))
      setOriginOpen(true)
      setLastSource(undefined)
      setLastFallback(undefined)
      setError(undefined)
    },
    [lang, seed],
  )

  /**
   * The shelf leaves this browser only when the player asks it to.
   *
   * localStorage is the whole database, so the file below *is* the backup: it can
   * be moved to another machine, kept in a repository, or read as plain JSON.
   */
  const exportRuns = useCallback(() => {
    const backup = exportSessions(lang)
    if (typeof document === 'undefined') return backup.sessions.length
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ravi-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    return backup.sessions.length
  }, [lang])

  const importRuns = useCallback(
    async (file: File) => {
      const text = await file.text()
      const result = importSessions(text, lang)
      setSessions(loadIndex())
      return result
    },
    [lang],
  )

  const restart = useCallback(() => freshRun(newSessionId()), [freshRun])

  const newSession = useCallback(() => freshRun(newSessionId()), [freshRun])

  const openSession = useCallback(
    (id: string) => {
      if (id === sessionId) return
      const saved = readSession(id, lang)
      if (!saved) return
      setSessionId(id)
      setState(saved)
      setOriginOpen(false)
      setLastSource(undefined)
      setLastFallback(undefined)
      setError(undefined)
    },
    [lang, sessionId],
  )

  const removeSession = useCallback(
    (id: string) => {
      deleteSession(id)
      const rest = loadIndex()
      setSessions(rest)
      // Deleting the run you are in has to land somewhere: the newest remaining
      // session, or a fresh one.
      if (id !== sessionId) return
      const nextId = rest[0]?.id
      const next = nextId ? readSession(nextId, lang) : undefined
      if (nextId && next) {
        setSessionId(nextId)
        setState(next)
        setOriginOpen(false)
      } else {
        freshRun(newSessionId())
      }
    },
    [freshRun, lang, sessionId],
  )

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    // Content is bilingual, so switching language is a view change, not a reset.
    setState((current) => ({ ...current, lang: next }))
  }, [])

  const updateSettings = useCallback((next: ProviderSettings) => {
    setSettings(next)
    saveSettings(next)
  }, [])

  const missionPrompt = useCallback(
    (mission: Mission) => {
      const title = resolveLoc(mission.title, lang)
      const place = resolveLoc(mission.place, lang)
      if (lang === 'fa') {
        return place
          ? `میخواهم سراغ «${title}» بروم؛ اول به ${place} میروم.`
          : `میخواهم سراغ «${title}» بروم و از نزدیک ببینم چه خبر است.`
      }
      return place
        ? `I want to follow up on "${title}" — starting at ${place}.`
        : `I want to follow up on "${title}" and see what is really going on.`
    },
    [lang],
  )

  return {
    state,
    lang,
    busy,
    exportRuns,
    importRuns,
    ...(error ? { error } : {}),
    ...(lastSource ? { lastSource } : {}),
    ...(lastMs ? { lastMs } : {}),
    demo,
    probed,
    ...(lastFallback ? { lastFallback } : {}),
    opening,
    health,
    settings,
    channel,
    setChannel,
    send,
    retry,
    restart,
    originOpen,
    startOrigin,
    skipOrigin,
    setLang,
    updateSettings,
    missionPrompt,
    sessions,
    sessionId,
    openSession,
    newSession,
    removeSession,
  }
}
