import { num, t } from '../core/i18n.ts'
import { IconChevronLeft, IconClose, IconPlus, IconSliders } from './icons.tsx'
import type { SessionMeta } from '../core/persistence.ts'
import type { Health } from './useGame.ts'
import type { Lang } from '../core/types.ts'

/**
 * The left column a chat client always has: the shelf of conversations, a button
 * that starts another one, and the machine's own settings at the bottom.
 *
 * It stays on the left in both directions — the app is RTL in Persian, but a
 * conversation list that jumps to the other side is a different app, not a
 * translation.
 */
export function Sidebar({
  lang,
  sessions,
  activeId,
  health,
  modelBadge,
  modelTitle,
  onNew,
  onOpen,
  onDelete,
  onSettings,
  onLang,
  onCollapse,
}: {
  lang: Lang
  sessions: SessionMeta[]
  activeId: string
  health: Health
  modelBadge: string
  modelTitle: string
  onNew: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onSettings: () => void
  onLang: (lang: Lang) => void
  onCollapse: () => void
}) {
  return (
    <aside className="sidebar" aria-label={t(lang, 'sessions')}>
      <div className="sidebar__brand">
        <span className="topbar__mark" aria-hidden="true">
          را
        </span>
        <span className="topbar__titles">
          <strong>{t(lang, 'appName')}</strong>
          <small>{t(lang, 'tagline')}</small>
        </span>
        <button
          type="button"
          className="iconbutton iconbutton--small sidebar__collapse"
          onClick={onCollapse}
          aria-label={t(lang, 'collapseSidebar')}
          title={t(lang, 'collapseSidebar')}
        >
          <IconChevronLeft size={15} />
        </button>
      </div>

      <button type="button" className="sidebar__new" onClick={onNew}>
        <IconPlus size={15} />
        {t(lang, 'newSession')}
      </button>

      <div className="sidebar__label">{t(lang, 'sessions')}</div>

      <ul className="sidebar__list">
        {sessions.length ? (
          sessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className="session"
                data-active={session.id === activeId}
                data-session={session.id}
                onClick={() => onOpen(session.id)}
                title={session.place}
              >
                <span className="session__title">{session.title}</span>
                <span className="session__meta">
                  {t(lang, 'day')} {num(lang, session.day)} · <span dir="ltr">{session.time}</span> ·{' '}
                  {num(lang, session.turn)}
                </span>
              </button>
              <button
                type="button"
                className="session__delete"
                aria-label={t(lang, 'deleteSession')}
                title={t(lang, 'deleteSession')}
                onClick={(event) => {
                  event.stopPropagation()
                  onDelete(session.id)
                }}
              >
                <IconClose size={13} />
              </button>
            </li>
          ))
        ) : (
          <li className="sidebar__empty">{t(lang, 'sessionsEmpty')}</li>
        )}
      </ul>

      <div className="sidebar__foot">
        <span className="sidebar__model" data-mode={health.mode} title={modelTitle}>
          {modelBadge}
        </span>
        <div className="sidebar__actions">
          <div className="langtoggle" role="group" aria-label={t(lang, 'language')}>
            <button type="button" aria-pressed={lang === 'fa'} onClick={() => onLang('fa')}>
              فا
            </button>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onLang('en')}>
              EN
            </button>
          </div>
          <button
            type="button"
            className="iconbutton"
            data-settings
            onClick={onSettings}
            aria-label={t(lang, 'settings')}
            title={t(lang, 'settings')}
          >
            <IconSliders size={15} />
          </button>
        </div>
      </div>
    </aside>
  )
}
