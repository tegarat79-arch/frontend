import { resolveLoc } from '../core/engine.ts'
import { t } from '../core/i18n.ts'
import type { GameState, Lang, Relation } from '../core/types.ts'
import { BipolarMeter, Meter } from './Meter.tsx'

function RelationRow({ relation, lang }: { relation: Relation; lang: Lang }) {
  return (
    <li className="relation" data-tone={relation.stance < -35 ? 'bad' : relation.stance > 35 ? 'good' : 'warn'}>
      <div className="relation__head">
        <span className="relation__name">{resolveLoc(relation.name, lang)}</span>
        <span className="relation__kind">
          {t(lang, relation.kind === 'person' ? 'people' : 'factions')}
        </span>
      </div>
      <BipolarMeter label={t(lang, 'stance')} value={relation.stance} lang={lang} />
      <BipolarMeter label={t(lang, 'trust')} value={relation.trust} lang={lang} />
      {relation.note ? <p className="relation__note">{resolveLoc(relation.note, lang)}</p> : null}
    </li>
  )
}

export function StatusPanel({ state, lang }: { state: GameState; lang: Lang }) {
  const { vitals, conditions } = state.player
  const people = state.relations.filter((relation) => relation.kind === 'person')
  const factions = state.relations.filter((relation) => relation.kind === 'faction')

  return (
    <div className="status">
      <section className="status__section">
        <h3 className="status__heading">{t(lang, 'vitals')}</h3>
        <div className="status__meters">
          <Meter label={t(lang, 'health')} value={vitals.health} lang={lang} />
          <Meter label={t(lang, 'mind')} value={vitals.mind} lang={lang} />
          <Meter label={t(lang, 'stamina')} value={vitals.stamina} lang={lang} />
          <Meter label={t(lang, 'hunger')} value={vitals.hunger} lang={lang} inverted />
          <Meter label={t(lang, 'thirst')} value={vitals.thirst} lang={lang} inverted />
        </div>
      </section>

      <section className="status__section">
        <h3 className="status__heading">{t(lang, 'conditions')}</h3>
        {conditions.length ? (
          <ul className="chips">
            {conditions.map((condition) => (
              <li key={condition.id} className="chip" data-severity={condition.severity}>
                <span className="chip__title">{resolveLoc(condition.title, lang)}</span>
                {condition.note ? (
                  <span className="chip__note">{resolveLoc(condition.note, lang)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, 'conditionsEmpty')}</p>
        )}
      </section>

      <section className="status__section">
        <h3 className="status__heading">{t(lang, 'relations')}</h3>
        {state.relations.length ? (
          <>
            {people.length ? (
              <>
                <h4 className="status__subheading">{t(lang, 'people')}</h4>
                <ul className="relations">
                  {people.map((relation) => (
                    <RelationRow key={relation.id} relation={relation} lang={lang} />
                  ))}
                </ul>
              </>
            ) : null}
            {factions.length ? (
              <>
                <h4 className="status__subheading">{t(lang, 'factions')}</h4>
                <ul className="relations">
                  {factions.map((relation) => (
                    <RelationRow key={relation.id} relation={relation} lang={lang} />
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : (
          <p className="empty">{t(lang, 'relationsEmpty')}</p>
        )}
      </section>
    </div>
  )
}
