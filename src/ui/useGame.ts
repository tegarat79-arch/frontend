/**
 * The browser-side game loop: one state object, one turn at a time, and a
 * visible answer to the question "where did this narration come from?".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveLoc } from '../core/engine.ts'
import {
  adoptLegacySave,
  deleteSession,
  freshGame,
  lastSessionId,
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
  /** `?demo=1` is on: the UI shows where the last turn came from. */
  demo: boolean
  /** The first health probe has answered. */
  probed: boolean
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
  // Boot: open the newest session, or rescue a pre-shelf save, or start one.
  const boot = useMemo(() => {
    const lang = detectLang()
    const rescued = adoptLegacySave(lang)
    if (DEMO) return { id: newSessionId(), saved: undefined, sessions: loadIndex() }
    if (rescued) return { id: rescued.id, saved: rescued.state, sessions: loadIndex() }
    const last = lastSessionId()
    const saved = last ? readSession(last, lang) : undefined
    if (last && saved) return { id: last, saved, sessions: loadIndex() }
    return { id: newSessionId(), saved: undefined, sessions: loadIndex() }
  }, [])
  const [sessionId, setSessionId] = useState(boot.id)
  const [sessions, setSessions] = useState<SessionMeta[]>(boot.sessions)
  const [state, setState] = useState<GameState>(boot.saved ?? freshGame(detectLang(), seed))
  const demo = DEMO
  const [originOpen, setOriginOpen] = useState(() => (demo ? false : !boot.saved))
  const [busy, setBusy] = useState(false)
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
    const adopt = (result: Health) => {
      if (result.mode !== 'model') return
      if (settings.mode === 'direct' && (!result.model || result.model === settings.model)) return
      setSettings((current) => {
        const next: ProviderSettings = {
          ...current,
          mode: 'direct',
          ...(result.model ? { model: result.model } : {}),
        }
        saveSettings(next)
        return next
      })
    }

    const probe = async () => {
      if (settings.mode === 'direct') {
        const direct = await probeDirect(settings)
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
        const direct = await probeDirect(settings)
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
    writeSession(sessionId, { ...state, lang })
    setSessions(loadIndex())
  }, [state, lang, sessionId])

  const transport = useMemo(() => {
    if (settings.mode === 'direct') return createDirectTransport(settings)
    return createProxyTransport()
  }, [settings])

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
        // No transport when the probe says there is nothing to talk to: the
        // offline narrator answers at once and the badge stays honest.
        // A probe that has already said "offline" for a known reason (CORS, a
        // rejected key) must not make the player wait out a 40-second timeout on
        // every turn: the fallback answers immediately and the badge explains why.
        // Before the first probe returns, "offline" is the initial guess rather
        // than an answer: try the narrator instead of writing the turn locally
        // for someone who typed within the first half-second.
        const online =
          health.mode === 'model' ||
          (settings.mode === 'direct' && !health.detail) ||
          !probed
        const startedAt = performance.now()
        const outcome = await runTurn(state, trimmed, card, {
          ...(online ? { transport } : {}),
          channel,
          research: lookupViaProxy,
        })
        setState(outcome.state)
        setLastSource(outcome.result.source)
        setLastMs(Math.round(performance.now() - startedAt))
        setLastFallback(outcome.result.fallbackReason)
        // A transport that failed mid-session is a fact about the gateway, not a
        // secret: the badge goes offline and the next probe may bring it back.
        if (outcome.result.fallbackReason) setHealth({ mode: 'offline', detail: outcome.result.fallbackReason })
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'turn failed')
      } finally {
        setBusy(false)
      }
    },
    [busy, state, transport, channel, health.mode, health.detail, settings.mode, probed],
  )

  const retry = useCallback(async () => {
    const attempt = lastAttempt.current
    if (!attempt) return
    await send(attempt.input, attempt.card)
  }, [send])

  const startOrigin = useCallback(
    (origin: Origin) => {
      setState((previous) => {
        const next = applyOrigin(previous, origin)
        writeSession(sessionId, next)
        return next
      })
      setOriginOpen(false)
    },
    [sessionId],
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
    ...(error ? { error } : {}),
    ...(lastSource ? { lastSource } : {}),
    ...(lastMs ? { lastMs } : {}),
    demo,
    probed,
    ...(lastFallback ? { lastFallback } : {}),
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
