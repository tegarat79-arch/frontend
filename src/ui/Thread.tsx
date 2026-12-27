import { useEffect, useRef } from 'react'
import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import type { GameState, Lang } from '../core/types.ts'

export function Thread({
  state,
  lang,
  busy,
}: {
  state: GameState
  lang: Lang
  busy: boolean
}) {
  const endRef = useRef<HTMLDivElement | null>(null)
  const count = state.log.length

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [count, busy])

  return (
    <div className="thread" aria-live="polite">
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
            data-source={entry.source ?? 'offline'}
            key={entry.id}
          >
            <div className="turn__meta">
              <span>
                {t(lang, 'day')} {num(lang, entry.day)}
              </span>
              <span className="dot" aria-hidden="true" />
              <time>{entry.time}</time>
              <span className="dot" aria-hidden="true" />
              <span>{resolveLoc(entry.place, lang)}</span>
            </div>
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
