import { useState } from 'react'
import { directoryPeople, directoryPlaces } from '../core/directory.ts'
import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import { TRAITS, bandOf as traitBandOf, bandProse } from '../core/traits.ts'
import type { TraitGroup } from '../core/traits.ts'
import type { Dict } from '../core/i18n.ts'
import type { GameState, Lang, Vitals } from '../core/types.ts'

/**
 * The status sheet describes a body, it does not measure one.
 *
 * A health bar is a game convention, not a fact about a person: nobody in a real
 * street knows they are "at 74%". What they know is that the cut has stopped
 * bleeding, that they are thirsty enough to be stupid, that their hands shake.
 * Internally the numbers still exist — the adjudicator needs them — but they are
 * never printed and never turned into a track.
 */

type Band = 'good' | 'warn' | 'bad'

const VITAL_PROSE: Record<keyof Vitals, Record<Band, { fa: string; en: string }>> = {
  health: {
    good: {
      fa: 'خون‌ریزی تازه‌ای نیست؛ بدنت کار می‌کند.',
      en: 'Nothing is bleeding fresh. Your body is working.',
    },
    warn: {
      fa: 'یک زخم باز داری که با هر حرکت کشیده می‌شود.',
      en: 'One cut is open, and every movement pulls it.',
    },
    bad: {
      fa: 'خون‌ریزی را با فشار دست نگه داشته‌ای. وقت زیاد نداری.',
      en: 'You are holding the bleeding shut with your palm. You do not have long.',
    },
  },
  mind: {
    good: { fa: 'سرت نسبتاً صاف است.', en: 'Your head is more or less straight.' },
    warn: {
      fa: 'فکرهایت تکه‌تکه می‌آیند و دیر می‌رسند.',
      en: 'Your thoughts arrive in pieces, and late.',
    },
    bad: {
      fa: 'بین آنچه دیدی و آنچه یادت هست، فاصله افتاده.',
      en: 'A gap has opened between what you saw and what you remember.',
    },
  },
  stamina: {
    good: { fa: 'نفس داری؛ می‌توانی راه بروی.', en: 'You have the wind to walk.' },
    warn: { fa: 'پاهایت سنگین شده‌اند.', en: 'Your legs have gone heavy.' },
    bad: { fa: 'نفس کم داری؛ باید بنشینی.', en: 'There is nothing left in you. You need to sit.' },
  },
  hunger: {
    good: { fa: 'گشنه نیستی.', en: 'You are not hungry.' },
    warn: { fa: 'معده‌ات صدا می‌دهد و خودت را نادیده می‌گیری.', en: 'Your stomach talks; you ignore it.' },
    bad: { fa: 'دست‌هایت از گشنگی می‌لرزند.', en: 'Your hands shake with hunger.' },
  },
  thirst: {
    good: { fa: 'دهانت خشک نیست.', en: 'Your mouth is not dry.' },
    warn: { fa: 'زبانت خشک است؛ باید آب پیدا کنی.', en: 'Your tongue is dry. Find water.' },
    bad: { fa: 'لب‌هایت ترک خورده و تمرکزت روی آب است.', en: 'Your lips have split and your mind is on water.' },
  },
}

function bandOf(key: keyof Vitals, value: number): Band {
  // Hunger and thirst are inverted: a high figure is the bad end.
  const inverted = key === 'hunger' || key === 'thirst'
  const good = inverted ? value < 45 : value > 65
  const bad = inverted ? value > 75 : value < 35
  return good ? 'good' : bad ? 'bad' : 'warn'
}

const GROUP_KEY: Record<TraitGroup, keyof Dict> = {
  body: 'traitBody',
  hands: 'traitHands',
  field: 'traitField',
  people: 'traitPeople',
}

export function StatusPanel({ state, lang }: { state: GameState; lang: Lang }) {
  const { vitals, conditions } = state.player
  const keys: Array<keyof Vitals> = ['health', 'mind', 'stamina', 'hunger', 'thirst']
  const [tab, setTab] = useState<'people' | 'places'>('people')
  const people = directoryPeople(state, lang)
  const places = directoryPlaces(state)
  const factions = state.relations.filter((relation) => relation.kind === 'faction')

  return (
    <div className="status">
      <section className="status__section">
        <h3 className="status__heading">{t(lang, 'vitals')}</h3>
        <ul className="body">
          {keys.map((key) => {
            const phrase = VITAL_PROSE[key][bandOf(key, vitals[key])]
            return (
              <li key={key} className="body__row" data-band={bandOf(key, vitals[key])}>
                <span className="body__label">{t(lang, key)}</span>
                <span className="body__value">{lang === 'fa' ? phrase.fa : phrase.en}</span>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Competence, in words. The figure behind each line belongs to the
          narrator and the adjudicator; the player reads what they could say about
          themselves out loud. */}
      <section className="status__section">
        <h3 className="status__heading">{t(lang, 'competence')}</h3>
        <div className="traits">
          {(Object.keys(GROUP_KEY) as TraitGroup[]).map((group) => {
            const rows = TRAITS.filter((entry) => entry.group === group)
              .map((entry) => {
                const skill = state.player.skills.find((candidate) => candidate.id === entry.id)
                const level = skill?.level ?? 0
                return { entry, level, trained: Boolean(skill) }
              })
              // An untouched competence stays out of sight: nobody lists the
              // things they have never done.
              .filter((row) => row.trained || row.level > 0)
            if (!rows.length) return null
            return (
              <div className="traits__group" key={group} data-group={group}>
                <h4 className="traits__heading">{t(lang, GROUP_KEY[group])}</h4>
                <ul className="traits__list">
                  {rows.map(({ entry, level }) => (
                    <li key={entry.id} className="trait" data-band={traitBandOf(level)}>
                      <span className="trait__name">{resolveLoc(entry.name, lang)}</span>
                      <span className="trait__value">{bandProse(level, lang, entry.id)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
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

      {/* Two small buttons, as asked: everyone the story has touched, and every
          place it has named. Colour answers "can I do something about this now?" */}
      <section className="status__section">
        <div className="tabbar" role="tablist" aria-label={t(lang, 'peopleTab')}>
          <button
            type="button"
            role="tab"
            className="tabbar__button"
            aria-selected={tab === 'people'}
            data-active={tab === 'people'}
            onClick={() => setTab('people')}
          >
            {t(lang, 'peopleTab')}
          </button>
          <button
            type="button"
            role="tab"
            className="tabbar__button"
            aria-selected={tab === 'places'}
            data-active={tab === 'places'}
            onClick={() => setTab('places')}
          >
            {t(lang, 'placesTab')}
          </button>
        </div>

        {tab === 'people' ? (
          people.length ? (
            <ul className="directory">
              {people.map((person) => (
                <li
                  key={person.key}
                  className="person"
                  data-colour={person.colour}
                  data-reachable={person.reachable}
                >
                  <span className="person__dot" data-colour={person.colour} aria-hidden="true" />
                  <div className="person__body">
                    <div className="person__head">
                      <span className="person__number">#{num(lang, person.number)}</span>
                      <span className="person__name">{resolveLoc(person.name, lang)}</span>
                      <span
                        className="person__score"
                        aria-label={t(lang, 'score')}
                        data-tone={person.score <= 3 ? 'bad' : person.score >= 7 ? 'good' : 'mid'}
                      >
                        {num(lang, person.score)}/۱۰
                      </span>
                    </div>
                    <p className="person__note">{resolveLoc(person.description, lang)}</p>
                    {person.reachable && person.colour !== 'green' ? (
                      <span className="person__flag">{t(lang, 'reachable')}</span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">{t(lang, 'noPeople')}</p>
          )
        ) : null}

        {tab === 'people' && factions.length ? (
          <ul className="factions">
            {factions.map((faction) => (
              <li key={faction.id} className="faction">
                <span className="faction__name">{resolveLoc(faction.name, lang)}</span>
                {faction.note ? (
                  <span className="faction__note">{resolveLoc(faction.note, lang)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {tab === 'places' && (places.length ? (
          <ul className="directory">
            {places.map((place) => (
              <li key={place.key} className="place" data-current={place.current}>
                <span className="place__dot" data-current={place.current} aria-hidden="true" />
                <div className="place__body">
                  <div className="place__head">
                    <span className="place__name">{resolveLoc(place.name, lang)}</span>
                    {place.current ? (
                      <span className="place__badge">{t(lang, 'hereNow')}</span>
                    ) : null}
                  </div>
                  <p className="place__note">{resolveLoc(place.note, lang)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, 'noPlaces')}</p>
        ))}
      </section>
    </div>
  )
}
