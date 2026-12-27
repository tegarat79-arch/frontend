import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import type { GameState, Lang } from '../core/types.ts'

const THREAT_LABEL = ['threatCalm', 'threatStirring', 'threatClose', 'threatImminent'] as const

export function Header({
  state,
  lang,
  onLang,
  onSettings,
}: {
  state: GameState
  lang: Lang
  onLang: (lang: Lang) => void
  onSettings: () => void
}) {
  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="topbar__mark" aria-hidden="true">
          را
        </span>
        <span className="topbar__titles">
          <strong>{t(lang, 'appName')}</strong>
          <small>{t(lang, 'tagline')}</small>
        </span>
      </div>

      <div className="topbar__scene">
        <span className="chiplet">
          {t(lang, 'day')} {num(lang, state.scene.day)}
        </span>
        <span className="chiplet" dir="ltr">
          {state.scene.time}
        </span>
        <span className="chiplet">{resolveLoc(state.scene.place, lang)}</span>
        {state.scene.weather ? (
          <span className="chiplet chiplet--muted">{resolveLoc(state.scene.weather, lang)}</span>
        ) : null}
        <span className="chiplet chiplet--threat" data-level={state.scene.threat}>
          {t(lang, 'threat')}: {t(lang, THREAT_LABEL[state.scene.threat] ?? 'threatCalm')}
        </span>
      </div>

      <div className="topbar__controls">
        <div className="langtoggle" role="group" aria-label={t(lang, 'language')}>
          <button
            type="button"
            aria-pressed={lang === 'fa'}
            onClick={() => onLang('fa')}
          >
            فا
          </button>
          <button
            type="button"
            aria-pressed={lang === 'en'}
            onClick={() => onLang('en')}
          >
            EN
          </button>
        </div>
        <button
          type="button"
          className="iconbutton"
          onClick={onSettings}
          aria-label={t(lang, 'settings')}
          title={t(lang, 'settings')}
        >
          ⚙
        </button>
      </div>
    </header>
  )
}
