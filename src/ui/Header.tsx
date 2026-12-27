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
      {/* Where and when, in two weights: the place is the title of the scene, the
          hour and the weather are its caption. Five equal chips read as a debug
          readout; a title with a caption reads as a page. */}
      <div className="topbar__scene">
        <span className="topbar__place">{resolveLoc(state.scene.place, lang)}</span>
        <span className="topbar__meta">
          <span>
            {t(lang, 'day')} {num(lang, state.scene.day)}
          </span>
          <span className="topbar__dot" aria-hidden="true" />
          <span dir="ltr">{state.scene.time}</span>
          {state.scene.weather ? (
            <>
              <span className="topbar__dot" aria-hidden="true" />
              <span className="topbar__weather">{resolveLoc(state.scene.weather, lang)}</span>
            </>
          ) : null}
        </span>
      </div>

      <span className="chiplet chiplet--threat" data-level={state.scene.threat}>
        <span className="chiplet__dot" aria-hidden="true" />
        {t(lang, THREAT_LABEL[state.scene.threat] ?? 'threatCalm')}
      </span>

      {/* Language and settings live in the sidebar's footer, where a chat client
          keeps them: the header is only about this scene. */}
    </header>
  )
}
