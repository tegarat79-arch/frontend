import { useState } from 'react'
import { t } from '../core/i18n.ts'
import type { ProviderSettings } from '../core/persistence.ts'
import type { Health } from './useGame.ts'
import type { Lang } from '../core/types.ts'

export function SettingsSheet({
  lang,
  settings,
  health,
  onUpdate,
  onRestart,
}: {
  lang: Lang
  settings: ProviderSettings
  health: Health
  onUpdate: (settings: ProviderSettings) => void
  onRestart: () => void
}) {
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [key, setKey] = useState(settings.apiKey ?? '')

  return (
    <div className="settings">
      <section className="settings__section">
        <h3>{t(lang, 'modelSettings')}</h3>
        <p className="settings__hint">
          {health.mode === 'model' ? t(lang, 'modelBadge') : t(lang, 'offlineHint')}
          {health.provider ? (
            <span className="settings__mono">
              {health.provider}
              {health.model ? ` · ${health.model}` : ''}
            </span>
          ) : null}
        </p>

        <label className="field">
          <span>{t(lang, 'baseUrl')}</span>
          <input
            type="url"
            dir="ltr"
            value={settings.baseUrl}
            onChange={(event) => onUpdate({ ...settings, baseUrl: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t(lang, 'modelName')}</span>
          <input
            type="text"
            dir="ltr"
            value={settings.model}
            onChange={(event) => onUpdate({ ...settings, model: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t(lang, 'apiKey')}</span>
          <input
            type="password"
            dir="ltr"
            autoComplete="off"
            placeholder="sk-…"
            value={key}
            onChange={(event) => {
              setKey(event.target.value)
              onUpdate({ ...settings, apiKey: event.target.value || undefined })
            }}
          />
          <small>{t(lang, 'apiKeyHint')}</small>
        </label>
      </section>

      <section className="settings__section">
        <h3>{t(lang, 'restart')}</h3>
        {confirmRestart ? (
          <div className="settings__confirm">
            <p>{t(lang, 'restartConfirm')}</p>
            <div className="settings__row">
              <button type="button" className="button button--danger" onClick={onRestart}>
                {t(lang, 'confirm')}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => setConfirmRestart(false)}
              >
                {t(lang, 'cancel')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="button" onClick={() => setConfirmRestart(true)}>
            {t(lang, 'newGame')}
          </button>
        )}
      </section>
    </div>
  )
}
