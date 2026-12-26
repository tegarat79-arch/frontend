import { resolveLoc } from '../core/engine.ts'
import { t } from '../core/i18n.ts'
import type { GameState, Lang, Relation, Vitals } from '../core/types.ts'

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

const STANCE_WORDS: Array<{ upTo: number; fa: string; en: string; tone: Band }> = [
  { upTo: -40, fa: 'از تو متنفر است', en: 'past being reasonable with you', tone: 'bad' },
  { upTo: -15, fa: 'سرد', en: 'cold', tone: 'warn' },
  { upTo: 15, fa: 'بی‌طرف', en: 'neutral', tone: 'warn' },
  { upTo: 40, fa: 'به تو اعتماد دارد', en: 'trusts you', tone: 'good' },
  { upTo: 101, fa: 'با توست', en: 'with you', tone: 'good' },
]

const TRUST_WORDS: Array<{ upTo: number; fa: string; en: string }> = [
  { upTo: -40, fa: 'روبه‌رویت دروغ می‌گوید', en: 'lies to your face' },
  { upTo: -10, fa: 'چیزی را پنهان می‌کند', en: 'is hiding something' },
  { upTo: 25, fa: 'احتیاط می‌کند', en: 'is careful with you' },
  { upTo: 60, fa: 'راست می‌گوید، تا جایی که می‌داند', en: 'tells the truth, as far as they know it' },
  { upTo: 101, fa: 'چیزی از تو پنهان نمی‌کند', en: 'hides nothing from you' },
]

function word<T extends { upTo: number }>(list: T[], value: number): T {
  return list.find((entry) => value <= entry.upTo) ?? list[list.length - 1]!
}

function RelationRow({ relation, lang }: { relation: Relation; lang: Lang }) {
  const stance = word(STANCE_WORDS, relation.stance)
  const trust = word(TRUST_WORDS, relation.trust)
  return (
    <li className="relation" data-tone={stance.tone}>
      {/* The group heading already says whether these are people or factions;
          repeating it inside every row looked like a stray label. */}
      <div className="relation__head">
        <span className="relation__name">{resolveLoc(relation.name, lang)}</span>
      </div>
      <p className="relation__read">
        {lang === 'fa' ? stance.fa : stance.en} · {lang === 'fa' ? trust.fa : trust.en}
      </p>
      {relation.note ? <p className="relation__note">{resolveLoc(relation.note, lang)}</p> : null}
    </li>
  )
}

export function StatusPanel({ state, lang }: { state: GameState; lang: Lang }) {
  const { vitals, conditions } = state.player
  const people = state.relations.filter((relation) => relation.kind === 'person')
  const factions = state.relations.filter((relation) => relation.kind === 'faction')
  const keys: Array<keyof Vitals> = ['health', 'mind', 'stamina', 'hunger', 'thirst']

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
