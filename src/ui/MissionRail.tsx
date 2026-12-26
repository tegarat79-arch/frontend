import { resolveLoc } from '../core/engine.ts'
import { t } from '../core/i18n.ts'
import type { Lang, Mission, MissionStatus } from '../core/types.ts'
import { Reveal, RevealPanel } from './Reveal.tsx'

const STATUS_KEY: Record<MissionStatus, keyof typeof import('../core/i18n.ts').fa> = {
  active: 'active',
  done: 'done',
  failed: 'failed',
  open: 'statusOpen',
  merged: 'mergedInto',
  expired: 'expired',
}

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
            <span className="thread-item__place">
              {resolveLoc(mission.place, lang) ||
                t(lang, mission.kind === 'mission' ? 'missions' : 'events')}
            </span>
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
  const byKind = (kind: Mission['kind']) =>
    missions
      .filter((mission) => mission.kind === kind)
      .sort((a, b) => {
        const rank = (mission: Mission) => (spent.includes(mission.status) ? 1 : 0)
        if (rank(a) !== rank(b)) return rank(a) - rank(b)
        return b.urgency - a.urgency
      })
  const missionList = byKind('mission')
  const eventList = byKind('event')

  return (
    <div className="rail__body">
      <section className="rail__group">
        <h2 className="rail__heading">{t(lang, 'missions')}</h2>
        {missionList.length ? (
          missionList.map((mission) => (
            <ThreadItem
              key={mission.id}
              mission={mission}
              missions={missions}
              lang={lang}
              onJump={onJump}
            />
          ))
        ) : (
          <p className="rail__empty">{t(lang, 'missionsEmpty')}</p>
        )}
      </section>
      <section className="rail__group">
        <h2 className="rail__heading">{t(lang, 'events')}</h2>
        {eventList.length ? (
          eventList.map((mission) => (
            <ThreadItem
              key={mission.id}
              mission={mission}
              missions={missions}
              lang={lang}
              onJump={onJump}
            />
          ))
        ) : (
          <p className="rail__empty">{t(lang, 'missionsEmpty')}</p>
        )}
      </section>
      <p className="rail__legend">
        {t(lang, 'holdHint')} · {t(lang, 'status')}:{' '}
        {(['active', 'open', 'merged', 'expired'] as MissionStatus[]).map((status) => (
          <span key={status} data-status={status} className="rail__legend-item">
            {t(lang, STATUS_KEY[status])}
          </span>
        ))}
      </p>
    </div>
  )
}
