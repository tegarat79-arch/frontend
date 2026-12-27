import { resolveLoc } from '../core/engine.ts'
import { t } from '../core/i18n.ts'
import type { Lang, Mission, MissionStatus } from '../core/types.ts'
import { Reveal, RevealPanel } from './Reveal.tsx'

function Urgency({ level }: { level: number }) {
  return (
    <span className="urgency" aria-hidden="true" data-level={level}>
      {[0, 1, 2].map((index) => (
        <i key={index} data-on={index < level} />
      ))}
    </span>
  )
}

function ThreadItem({
  mission,
  missions,
  lang,
  onJump,
}: {
  mission: Mission
  missions: Mission[]
  lang: Lang
  onJump: (mission: Mission) => void
}) {
  const host = mission.mergedInto
    ? missions.find((entry) => entry.id === mission.mergedInto)
    : undefined
  return (
    <Reveal>
      {({ open, id, handlers }) => (
        <div className="thread-item" data-status={mission.status} data-kind={mission.kind}>
          <button
            type="button"
            className="thread-item__button"
            aria-describedby={open ? id : undefined}
            onFocus={handlers.onFocus}
            onBlur={handlers.onBlur}
            onPointerEnter={handlers.onPointerEnter}
            onPointerLeave={handlers.onPointerLeave}
            onPointerDown={handlers.onPointerDown}
            onPointerUp={handlers.onPointerUp}
            onPointerCancel={handlers.onPointerCancel}
            onClick={() => onJump(mission)}
            onKeyDown={handlers.onKeyDown}
          >
            <span className="thread-item__head">
              <span className="thread-item__title">{resolveLoc(mission.title, lang)}</span>
              <Urgency level={mission.urgency} />
            </span>
            <span className="thread-item__preview">{resolveLoc(mission.summary, lang)}</span>
            {resolveLoc(mission.place, lang) ? (
              <span className="thread-item__place">{resolveLoc(mission.place, lang)}</span>
            ) : null}
            {mission.mergedInto ? (
              <span className="thread-item__merged">
                ↳ {t(lang, 'mergedInto')}:{' '}
                {host ? resolveLoc(host.title, lang) : mission.mergedInto}
              </span>
            ) : null}
          </button>
          <RevealPanel id={id} open={open} align="end">
            <p className="reveal__body">{resolveLoc(mission.summary, lang)}</p>
            {mission.steps?.length ? (
              <ul className="reveal__steps">
                {mission.steps.map((step) => (
                  <li key={step.id} data-done={step.done}>
                    <span aria-hidden="true">{step.done ? '✓' : '○'}</span>
                    {resolveLoc(step.title, lang)}
                  </li>
                ))}
              </ul>
            ) : null}
            {mission.stake ? (
              <p className="reveal__stake">
                <strong>{t(lang, 'stake')}:</strong> {resolveLoc(mission.stake, lang)}
              </p>
            ) : null}
            <button type="button" className="reveal__action" onClick={() => onJump(mission)}>
              {t(lang, 'jumpTo')}
            </button>
          </RevealPanel>
        </div>
      )}
    </Reveal>
  )
}

/**
 * The rail is a log of what the world is doing, not a quest list.
 *
 * It used to have two sections — missions the player had accepted, and events. The
 * missions were the reason the world felt like it was waiting: nothing happened
 * until you picked a card. Now there is one list, it is written by the world, and
 * the player reads it to catch up rather than to tick it off.
 */
export function MissionRail({
  missions,
  lang,
  onJump,
}: {
  missions: Mission[]
  lang: Lang
  onJump: (mission: Mission) => void
}) {
  const spent: MissionStatus[] = ['done', 'failed', 'merged', 'expired']
  const events = missions
    .filter((mission) => mission.kind === 'event')
    .sort((a, b) => {
      const rank = (mission: Mission) => (spent.includes(mission.status) ? 1 : 0)
      if (rank(a) !== rank(b)) return rank(a) - rank(b)
      return b.urgency - a.urgency
    })

  return (
    <div className="rail__body">
      <section className="rail__group">
        <h2 className="rail__heading">{t(lang, 'events')}</h2>
        {events.length ? (
          events.map((mission) => (
            <ThreadItem
              key={mission.id}
              mission={mission}
              missions={missions}
              lang={lang}
              onJump={onJump}
            />
          ))
        ) : (
          <p className="rail__empty">{t(lang, 'eventsEmpty')}</p>
        )}
      </section>
    </div>
  )
}
