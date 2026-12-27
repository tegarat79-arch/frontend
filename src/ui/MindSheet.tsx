import { visibleCast } from '../core/agents.ts'
import { relationshipLine } from '../core/decisions.ts'
import { dossierLines } from '../core/dossier.ts'
import { num, t } from '../core/i18n.ts'
import type { Dict } from '../core/i18n.ts'
import { resolveLoc } from '../core/loc.ts'
import { openFacts } from '../core/memory.ts'
import { analyseRhythm } from '../core/rhythm.ts'
import type { Act, Beat } from '../core/rhythm.ts'
import type { Channel, GameState, Lang } from '../core/types.ts'
import { GraphView } from './GraphView.tsx'

const KIND_LABEL: Record<string, { fa: string; en: string }> = {
  clue: { fa: 'سرنخ', en: 'Clue' },
  insight: { fa: 'دریافت', en: 'Insight' },
  promise: { fa: 'قول', en: 'Promise' },
  secret: { fa: 'پنهان', en: 'Secret' },
  fact: { fa: 'رخداد', en: 'Development' },
}

const BEAT_KEY: Record<Beat, keyof Dict> = {
  complication: 'beatComplication',
  revelation: 'beatRevelation',
  escalation: 'beatEscalation',
  breather: 'beatBreather',
  closure: 'beatClosure',
  turn: 'beatTurn',
}

const ACT_KEY: Record<Act, keyof Dict> = {
  setup: 'actSetup',
  rising: 'actRising',
  crisis: 'actCrisis',
  aftermath: 'actAftermath',
}

function stanceBand(state: GameState, id: string): 'cold' | 'neutral' | 'warm' {
  const stance = state.relations.find((relation) => relation.id === id)?.stance ?? 0
  return stance <= -20 ? 'cold' : stance >= 20 ? 'warm' : 'neutral'
}

/**
 * Mindspace: the third sheet. It is both a mode switch (talk to the narrator
 * inside your head) and a picture of what the character currently knows, who is
 * pushing on them, and how the pieces connect.
 */
export function MindSheet({
  state,
  lang,
  channel,
  onChannel,
  highlight,
  onHighlight,
}: {
  state: GameState
  lang: Lang
  channel: Channel
  onChannel: (channel: Channel) => void
  highlight?: string
  onHighlight: (id: string | undefined) => void
}) {
  const facts = openFacts(state)
  const cast = visibleCast(state)
  const desk = dossierLines(state.dossier)
  const rhythm = analyseRhythm(state)

  return (
    <div className="mind">
      <section className="mind__mode">
        <button
          type="button"
          className="mind__toggle"
          aria-pressed={channel === 'mind'}
          onClick={() => onChannel(channel === 'mind' ? 'scene' : 'mind')}
        >
          <span className="mind__switch" data-on={channel === 'mind'} aria-hidden="true">
            <i />
          </span>
          <span>
            <strong>{t(lang, 'mindToggle')}</strong>
            <small>{t(lang, 'mindHint')}</small>
          </span>
        </button>
      </section>

      <section className="mind__section" data-rhythm={rhythm.beat}>
        <h3>
          {t(lang, 'rhythm')}
          <em className="mind__act">{t(lang, ACT_KEY[rhythm.act])}</em>
        </h3>
        <p className="mind__hint">{t(lang, 'rhythmHint')}</p>
        <div className="rhythm">
          <div className="rhythm__meter" aria-hidden="true">
            <i style={{ inlineSize: `${rhythm.tension}%` }} data-beat={rhythm.beat} />
          </div>
          <div className="rhythm__row">
            <span className="rhythm__beat">{t(lang, BEAT_KEY[rhythm.beat])}</span>
            <span className="rhythm__value">
              {t(lang, 'tension')} {num(lang, rhythm.tension)}
            </span>
          </div>
          <p className="rhythm__reason">
            {resolveLoc(rhythm.reason, lang)
              .split(' · ')
              .map((part) => (
                <span key={part} className="rhythm__chip">
                  {part}
                </span>
              ))}
          </p>
        </div>
      </section>

      <section className="mind__section">
        <h3>{t(lang, 'network')}</h3>
        <GraphView state={state} lang={lang} {...(highlight ? { highlight } : {})} />
      </section>

      <section className="mind__section">
        <h3>{t(lang, 'insights')}</h3>
        {facts.length ? (
          <ul className="facts">
            {facts.map((fact) => (
              <li
                key={fact.id}
                className="fact"
                data-kind={fact.kind}
                data-status={fact.status}
                onMouseEnter={() => onHighlight(fact.id)}
                onMouseLeave={() => onHighlight(undefined)}
              >
                <span className="fact__kind">
                  {resolveLoc(KIND_LABEL[fact.kind] ?? KIND_LABEL.clue!, lang)}
                  {fact.pinned ? <em className="fact__pin">{t(lang, 'pinned')}</em> : null}
                </span>
                <p className="fact__text">{resolveLoc(fact.text, lang)}</p>
                {fact.links.length ? (
                  <span className="fact__links">{fact.links.join(' · ')}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, 'insightsEmpty')}</p>
        )}
      </section>

      <section className="mind__section" data-empty={desk.length ? undefined : 'true'}>
        <h3>{t(lang, 'researchDesk')}</h3>
        {desk.length ? (
          <ul className="facts facts--desk">
            {desk.map((line) => (
              <li key={line} className="fact" data-kind="insight">
                <p className="fact__text">{line}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, 'researchDeskEmpty')}</p>
        )}
      </section>

      <section className="mind__section">
        <h3>{t(lang, 'cast')}</h3>
        <ul className="cast">
          {cast.map((character) => (
            <li
              key={character.id}
              className="cast__row"
              data-presence={character.presence}
              onMouseEnter={() => onHighlight(character.id)}
              onMouseLeave={() => onHighlight(undefined)}
            >
              <div className="cast__head">
                <strong>{resolveLoc(character.name, lang)}</strong>
                <span className="cast__presence">
                  {t(lang, character.presence === 'present' ? 'presentOn' : 'offstage')}
                </span>
              </div>
              <p className="cast__line">
                <span>{t(lang, 'want')}</span> {resolveLoc(character.drives.want, lang)}
              </p>
              <p className="cast__line cast__line--fear">
                <span>{t(lang, 'fear')}</span> {resolveLoc(character.drives.fear, lang)}
              </p>
              <p className="cast__line cast__line--bond" data-stance={stanceBand(state, character.id)}>
                <span>{t(lang, 'bond')}</span> {relationshipLine(state, character.id, lang)}
              </p>
              <div className="cast__agenda">
                <span className="cast__agenda-title">
                  {t(lang, 'agenda')}: {resolveLoc(character.agenda.title, lang)}
                </span>
                <span className="cast__agenda-track">
                  <i style={{ inlineSize: `${character.agenda.progress}%` }} />
                </span>
                <span className="cast__agenda-value">{num(lang, character.agenda.progress)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
