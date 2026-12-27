import { useEffect, useRef } from 'react'
import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import type { GameState, Lang } from '../core/types.ts'

export function Thread({
  state,
  lang,
  busy,
  opening,
  probing,
}: {
  state: GameState
  lang: Lang
  busy: boolean
  opening?: boolean
  /** Nothing may be said about the scene until we know whether a narrator exists. */
  probing?: boolean
}) {
  const endRef = useRef<HTMLDivElement | null>(null)
  const count = state.log.length
  // The header already says where and when we are, so a turn only repeats it when
  // the scene actually moved. Every-line repetition is what makes a transcript
  // read like a log file instead of a conversation.
  let lastMeta = ''

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [count, busy])

  return (
    <div className="thread" aria-live="polite">
      {state.log.length === 0 ? (
        <p
          className="thread__empty"
          data-state={busy || opening ? 'writing' : probing ? 'probing' : 'empty'}
        >
          {busy || opening
            ? t(lang, 'openingNow')
            : probing
              ? t(lang, 'probingNow')
              : t(lang, 'openFailed')}
        </p>
      ) : null}
      {state.log.map((entry) => {
        const text = resolveLoc(entry.text, lang)
        if (entry.role === 'player') {
          return (
            <div
              className="turn turn--player"
              data-channel={entry.channel === 'mind' ? 'mind' : 'scene'}
              key={entry.id}
            >
              <div className="turn__bubble">{text}</div>
            </div>
          )
        }
        if (entry.role === 'system') {
          return (
            <div className="turn turn--system" key={entry.id}>
              <span>{text}</span>
            </div>
          )
        }
        return (
          <article
            className="turn turn--narrator"
            data-channel={entry.channel === 'mind' ? 'mind' : 'scene'}
            data-source={entry.source ?? 'model'}
            key={entry.id}
          >
            {(() => {
              const meta = `${entry.day}|${entry.time}|${entry.place.fa}`
              const moved = meta !== lastMeta
              lastMeta = meta
              return moved ? (
                <div className="turn__meta">
                  <span>
                    {t(lang, 'day')} {num(lang, entry.day)}
                  </span>
                  <span className="dot" aria-hidden="true" />
                  <time>{entry.time}</time>
                  <span className="dot" aria-hidden="true" />
                  <span>{resolveLoc(entry.place, lang)}</span>
                </div>
              ) : null
            })()}
            {text.split('\n\n').map((paragraph, index) => (
              <p key={`${entry.id}-${index}`}>{paragraph}</p>
            ))}
          </article>
        )
      })}

      {busy ? (
        <div className="turn turn--pending">
          <span className="pulse" aria-hidden="true" />
          <span>{t(lang, 'thinking')}</span>
        </div>
      ) : null}

      <div ref={endRef} />
    </div>
  )
}
