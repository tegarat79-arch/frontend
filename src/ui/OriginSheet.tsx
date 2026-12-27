import { useState } from 'react'
import { num, t } from '../core/i18n.ts'
import { emptyOriginInput, isValidOrigin, makeOrigin } from '../core/origin.ts'
import type { OriginInput } from '../core/origin.ts'
import type { SessionMeta } from '../core/persistence.ts'
import type { Lang, Origin } from '../core/types.ts'

/**
 * The only form in the game.
 *
 * It appears once, before the first line, and asks the five things the narrator
 * cannot invent for you: a name, a temperament, a body, a past, and why you are
 * standing here. Everything after this is play — and the answers become a prompt
 * section, not a profile page.
 */
export function OriginSheet({
  lang,
  savedRuns = 0,
  runs = [],
  onStart,
  onSkip,
  onOpenRun,
}: {
  lang: Lang
  /** How many earlier conversations this browser still holds. */
  savedRuns?: number
  /** The shelf itself, so a returning player can go back in without typing again. */
  runs?: SessionMeta[]
  onStart: (origin: Origin) => void
  onSkip: () => void
  onOpenRun?: (id: string) => void
}) {
  const [values, setValues] = useState<OriginInput>(emptyOriginInput())
  const [touched, setTouched] = useState(false)

  const fields: Array<{ key: keyof OriginInput; label: string; hint: string; lines: number }> = [
    { key: 'name', label: t(lang, 'originName'), hint: t(lang, 'originNameHint'), lines: 1 },
    {
      key: 'temperament',
      label: t(lang, 'originTemperament'),
      hint: t(lang, 'originTemperamentHint'),
      lines: 3,
    },
    { key: 'looks', label: t(lang, 'originLooks'), hint: t(lang, 'originLooksHint'), lines: 2 },
    { key: 'past', label: t(lang, 'originPast'), hint: t(lang, 'originPastHint'), lines: 2 },
    { key: 'context', label: t(lang, 'originContext'), hint: t(lang, 'originContextHint'), lines: 2 },
    { key: 'start', label: t(lang, 'originStartPoint'), hint: t(lang, 'originStartPointHint'), lines: 2 },
    { key: 'want', label: t(lang, 'originWant'), hint: t(lang, 'originWantHint'), lines: 2 },
    { key: 'fear', label: t(lang, 'originFear'), hint: t(lang, 'originFearHint'), lines: 2 },
    { key: 'keepsake', label: t(lang, 'originKeepsake'), hint: t(lang, 'originKeepsakeHint'), lines: 2 },
  ]

  const submit = () => {
    setTouched(true)
    if (!isValidOrigin(values)) return
    onStart(makeOrigin(values))
  }

  return (
    <div className="origin" role="dialog" aria-modal="true" aria-label={t(lang, 'originTitle')}>
      <form
        className="origin__panel"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <header className="origin__head">
          <h2>{t(lang, 'originTitle')}</h2>
          <p>{t(lang, 'originHint')}</p>
        </header>

        <div className="origin__fields">
          {fields.map((field) => (
            <label className="origin__field" key={field.key} data-field={field.key}>
              <span className="origin__label">{field.label}</span>
              {field.lines === 1 ? (
                <input
                  value={values[field.key]}
                  onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                  aria-label={field.label}
                  autoFocus
                  maxLength={40}
                />
              ) : (
                <textarea
                  value={values[field.key]}
                  onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                  aria-label={field.label}
                  rows={field.lines}
                  maxLength={400}
                />
              )}
              <small>{field.hint}</small>
            </label>
          ))}
          <p className="origin__blank">{t(lang, 'originBlankNote')}</p>
          {savedRuns > 0 ? (
            <p className="origin__shelf">
              {t(lang, 'originShelf').replace('{n}', String(savedRuns))}
            </p>
          ) : null}
        </div>

        {touched && !isValidOrigin(values) ? (
          <p className="origin__error" role="alert">
            {t(lang, 'originRequired')}
          </p>
        ) : null}

        <footer className="origin__foot">
          <button type="submit" className="origin__start">
            {t(lang, 'originStart')}
          </button>
          <button type="button" className="origin__skip" onClick={onSkip}>
            {t(lang, 'originSkip')}
          </button>
        </footer>

        {/* The form is a modal, so the sidebar is behind it: a player who comes back
            to finish yesterday's run would otherwise have to fill the form again
            just to reach their own story. */}
        {onOpenRun && runs.length ? (
          <section className="origin__runs">
            <h3>{t(lang, 'continueSaved')}</h3>
            <ul>
              {runs.slice(0, 5).map((run) => (
                <li key={run.id}>
                  <button type="button" data-run={run.id} onClick={() => onOpenRun(run.id)}>
                    <span className="origin__run-title">{run.title}</span>
                    <span className="origin__run-meta">
                      {t(lang, 'day')} {num(lang, run.day)} · <span dir="ltr">{run.time}</span> ·{' '}
                      {num(lang, run.turn)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </form>
    </div>
  )
}
