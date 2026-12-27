import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import type { GameState, Lang } from '../core/types.ts'

const THREAT_LABEL = ['threatCalm', 'threatStirring', 'threatClose', 'threatImminent'] as const

export function Header({
  state,
  lang,
}: {
  state: GameState
  lang: Lang
  onLang?: (lang: Lang) => void
}) {
  return (
    <header className="topbar">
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

      {/* Language and settings live in the sidebar's footer, where a chat client
          keeps them: the header is only about this scene. */}
      <span className="topbar__controls" aria-hidden="true" />
    </header>
  )
}
