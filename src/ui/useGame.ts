/**
 * The browser-side game loop: one state object, one turn at a time, and a
 * visible answer to the question "where did this narration come from?".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveLoc } from '../core/engine.ts'
import {
  clearSave,
  freshGame,
  loadSave,
  loadSettings,
  saveSettings,
  writeSave,
  type ProviderSettings,
} from '../core/persistence.ts'
import { createDirectTransport, createProxyTransport, probeNarrator } from '../core/transport.ts'
import { applyOrigin } from '../core/origin.ts'
import { runTurn } from '../core/turn.ts'
import type { ActionCard, Channel, GameState, Lang, Mission, Origin } from '../core/types.ts'

export type Health = {
  mode: 'model' | 'offline'
  provider?: string
  model?: string
  detail?: string
}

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
}

export function useGame(): GameApi {
  const [lang, setLangState] = useState<Lang>(detectLang)
  // One read of the save slot: whether the origin form is needed depends on it,
  // and asking twice would be sloppy.
  const boot = useMemo(() => {
    const saved = loadSave(detectLang())
    return { saved, state: saved ?? freshGame(detectLang()) }
  }, [])
  const [state, setState] = useState<GameState>(boot.state)
  const [originOpen, setOriginOpen] = useState(() => !boot.saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [lastSource, setLastSource] = useState<'model' | 'offline' | undefined>()
  const [lastFallback, setLastFallback] = useState<string | undefined>()
  const [health, setHealth] = useState<Health>({ mode: 'offline' })
  const [settings, setSettings] = useState<ProviderSettings>(loadSettings)
  const [channel, setChannel] = useState<Channel>('scene')
  const lastAttempt = useRef<{ input: string; card?: ActionCard } | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void probeNarrator()
      .then((result) => {
        if (cancelled) return
        setHealth(result as Health)
      })
      .catch(() => setHealth({ mode: 'offline' }))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    writeSave({ ...state, lang })
  }, [state, lang])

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
        const outcome = await runTurn(state, trimmed, card, { transport, channel })
        setState(outcome.state)
        setLastSource(outcome.result.source)
        setLastFallback(outcome.result.fallbackReason)
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : 'turn failed')
      } finally {
        setBusy(false)
      }
    },
    [busy, state, transport, channel],
  )

  const retry = useCallback(async () => {
    const attempt = lastAttempt.current
    if (!attempt) return
    await send(attempt.input, attempt.card)
  }, [send])

  const startOrigin = useCallback((origin: Origin) => {
    setState((previous) => {
      const next = applyOrigin(previous, origin)
      writeSave(next)
      return next
    })
    setOriginOpen(false)
  }, [])

  const skipOrigin = useCallback(() => setOriginOpen(false), [])

  const restart = useCallback(() => {
    clearSave()
    setState(freshGame(lang))
    setOriginOpen(true)
    setLastSource(undefined)
    setLastFallback(undefined)
    setError(undefined)
  }, [lang])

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
  }
}
