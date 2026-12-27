import { useCallback, useEffect, useState } from 'react'
import {
  ANONYMOUS_TOKEN,
  type CatalogueEntry,
  FREE_MODELS,
  freeCatalogueFrom,
  modelsEndpoint,
} from '../core/freeModels.ts'
import { PROVIDERS, providerForBase } from '../core/providers.ts'
import { fallbackRoutes } from '../core/providers.ts'
import { probeDirect } from '../core/transport.ts'
import { t } from '../core/i18n.ts'
import { defaultSettings, type ProviderSettings } from '../core/persistence.ts'
import type { Health } from './useGame.ts'
import type { Lang } from '../core/types.ts'

interface CatalogState {
  status: 'idle' | 'loading' | 'ok' | 'degraded'
  free: string[]
}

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
  const [catalog, setCatalog] = useState<CatalogState>({ status: 'idle', free: [] })
  const [probe, setProbe] = useState<{ status: 'idle' | 'testing' | 'ok' | 'fail'; detail?: string }>({
    status: 'idle',
  })

  /**
   * The catalogue comes from the gateway, not from a hand-written list.
   *
   * It used to ask `/api/models` — our own proxy — which on a static host is a
   * 404, so the sheet silently showed six ids that had since been retired and
   * every one of them answered `404 model_not_found`. Asking the gateway works
   * from anywhere, including the published build.
   */
  const fetchCatalog = useCallback(async () => {
    setCatalog({ status: 'loading', free: [] })
    const base = (settings.baseUrl ?? '').trim()
    if (!base) {
      setCatalog({ status: 'degraded', free: FREE_MODELS.map((model) => model.id) })
      return
    }
    try {
      const response = await fetch(modelsEndpoint(base), {
        headers: { authorization: `Bearer ${settings.apiKey?.trim() || ANONYMOUS_TOKEN}` },
      })
      if (!response.ok) throw new Error(String(response.status))
      const payload = (await response.json()) as { data?: CatalogueEntry[] }
      const free = freeCatalogueFrom(payload.data)
      setCatalog({ status: free.length ? 'ok' : 'degraded', free })
    } catch {
      setCatalog({ status: 'degraded', free: FREE_MODELS.map((model) => model.id) })
    }
  }, [settings.baseUrl, settings.apiKey])

  // Ask once when the sheet opens: a list the player has to request is a list
  // that stays stale.
  useEffect(() => {
    void fetchCatalog()
  }, [fetchCatalog])

  /** Verified ids first, then whatever else the gateway calls free; capped so
   *  a 486-model catalogue cannot fill the sheet. */
  const catalogue = (() => {
    const known = FREE_MODELS.map((model) => model.id)
    const live = catalog.free.length ? catalog.free : []
    const ordered = [...known.filter((id) => !live.length || live.includes(id)), ...live]
    return [...new Set(ordered)].slice(0, 24)
  })()
  const noteFor = (id: string) => FREE_MODELS.find((model) => model.id === id)?.note

  return (
    <div className="settings">
      <section className="settings__section">
        <h3>
          {t(lang, 'modelSettings')}
          <span className="settings__state" data-state="ok">
            {t(lang, 'noKeyNeeded')}
          </span>
        </h3>
        <p className="settings__hint">
          {health.mode === 'model' ? t(lang, 'modelBadge') : t(lang, 'offlineHint')}
          {health.provider ? (
            <span className="settings__mono">
              {health.provider}
              {health.model ? ` · ${health.model}` : ''}
            </span>
          ) : null}
        </p>
        {health.mode === 'offline' && health.detail ? (
          <p className="settings__hint settings__hint--warn" dir="auto">
            {health.detail}
          </p>
        ) : null}

        <div className="field">
          <span>{t(lang, 'mode')}</span>
          <div className="segmented" role="group" aria-label={t(lang, 'mode')}>
            <button
              type="button"
              aria-pressed={settings.mode === 'proxy'}
              onClick={() => onUpdate({ ...settings, mode: 'proxy' })}
            >
              {t(lang, 'modeProxy')}
            </button>
            <button
              type="button"
              aria-pressed={settings.mode === 'direct'}
              onClick={() => onUpdate({ ...settings, mode: 'direct' })}
            >
              {t(lang, 'modeDirect')}
            </button>
          </div>
          <small>{t(lang, 'modeHint')}</small>
        </div>

        <div className="settings__row">
          <button
            type="button"
            className="button button--small"
            disabled={probe.status === 'testing'}
            onClick={() => {
              setProbe({ status: 'testing' })
              void probeDirect(settings, 9_000, fallbackRoutes(settings)).then((result) =>
                setProbe(
                  result.mode === 'model'
                    ? {
                        status: 'ok',
                        detail: [result.provider, result.model]
                          .filter(Boolean)
                          .join(' · ')
                          .concat(
                            result.baseUrl && providerForBase(result.baseUrl)?.baseUrl !== settings.baseUrl.trim().replace(/\/+$/, '')
                              ? ` — ${t(lang, 'fellBackTo')} ${providerForBase(result.baseUrl)?.label ?? result.baseUrl}`
                              : '',
                          ),
                      }
                    : {
                        status: 'fail',
                        // The steps are the answer to "why": which route was tried,
                        // and what the gateway said to each one.
                        detail: [
                          result.detail ?? 'no answer',
                          ...result.steps.filter((step) => !step.ok).map((step) => `${step.label}: ${step.detail ?? 'failed'}`),
                        ].join(' — '),
                      },
                ),
              )
            }}
          >
            {probe.status === 'testing' ? t(lang, 'testing') : t(lang, 'testConnection')}
          </button>
          {probe.status === 'ok' ? (
            <span className="tag tag--ok">
              {t(lang, 'testOk')}: {probe.detail}
            </span>
          ) : null}
          {probe.status === 'fail' ? (
            <span className="tag tag--warn" dir="auto">
              {t(lang, 'testFail')}: {probe.detail?.slice(0, 140)}
            </span>
          ) : null}
        </div>

        <label className="field field--check">
          <input
            type="checkbox"
            checked={settings.autoDirect !== false}
            onChange={(event) => onUpdate({ ...settings, autoDirect: event.target.checked })}
          />
          <span>
            {t(lang, 'autoDirect')}
            <small>{t(lang, 'autoDirectHint')}</small>
          </span>
        </label>

        <div className="field">
          <span>{t(lang, 'providers')}</span>
          <div className="modelchips">
            {PROVIDERS.map((provider) => {
              const active = providerForBase(settings.baseUrl)?.id === provider.id
              return (
                <button
                  key={provider.id}
                  type="button"
                  className="modelchip"
                  aria-pressed={active}
                  title={provider.note[lang]}
                  data-provider={provider.id}
                  onClick={() => onUpdate({ ...settings, baseUrl: provider.baseUrl, model: provider.model })}
                >
                  <span>{provider.label}</span>
                  <small className="modelchip__tag">
                    {provider.keyless ? t(lang, 'keyless') : t(lang, 'needsKey')}
                  </small>
                </button>
              )
            })}
          </div>
          <small>{t(lang, 'providersHint')}</small>
        </div>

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
          {catalog.status === 'ok' && settings.model.trim() ? (
            // The catalogue is the ground truth for "does this id exist here", so
            // the field says so instead of letting a typo fail in the middle of a
            // scene. A model the catalogue does not list is not a scandal — it may
            // belong to another host — hence a note, not an error.
            <small data-state={catalog.free.includes(settings.model.trim()) ? 'ok' : 'warn'}>
              {catalog.free.includes(settings.model.trim())
                ? t(lang, 'modelListed')
                : t(lang, 'modelNotListed')}
            </small>
          ) : null}
          <small>{t(lang, 'modelNameHint')}</small>
        </label>

        <div className="settings__row settings__row--reset">
          <button
            type="button"
            className="button button--small button--quiet"
            onClick={() => {
              // A base URL or model id remembered from an older build is the most
              // common reason a working gateway produces nothing: one click puts
              // the route and the model back to what was measured to work.
              setKey('')
              onUpdate({ ...defaultSettings })
            }}
          >
            {t(lang, 'resetProvider')}
          </button>
        </div>

        <div className="settings__catalog">
          <div className="settings__catalog-head">
            <span>{t(lang, 'freeModels')}</span>
            <button type="button" className="button button--small" onClick={() => void fetchCatalog()}>
              {catalog.status === 'loading' ? '…' : t(lang, 'fetchCatalog')}
            </button>
          </div>
          <div className="modelchips">
            {catalogue.map((id) => {
              const note = noteFor(id)
              return (
                <button
                  key={id}
                  type="button"
                  className="modelchip"
                  aria-pressed={settings.model === id}
                  title={note ? note[lang] : id}
                  onClick={() => onUpdate({ ...settings, model: id })}
                >
                  <span dir="ltr">{id}</span>
                </button>
              )
            })}
          </div>
          {catalog.status === 'degraded' ? (
            <p className="settings__hint settings__hint--warn">{t(lang, 'catalogFailed')}</p>
          ) : null}
        </div>

        <label className="field">
          <span>
            {t(lang, 'apiKey')} <em className="field__optional">({t(lang, 'keyOptional')})</em>
          </span>
          <input
            type="password"
            dir="ltr"
            autoComplete="off"
            placeholder="—"
            value={key}
            onChange={(event) => {
              setKey(event.target.value)
              onUpdate({ ...settings, apiKey: event.target.value || undefined })
            }}
          />
          <small>{t(lang, 'apiKeyHint')}</small>
        </label>

        <label className="field field--check">
          <input
            type="checkbox"
            checked={Boolean(settings.rememberKey)}
            onChange={(event) => onUpdate({ ...settings, rememberKey: event.target.checked })}
          />
          <span>
            {t(lang, 'rememberKey')}
            <small>{t(lang, 'rememberKeyHint')}</small>
          </span>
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
              <button type="button" className="button" onClick={() => setConfirmRestart(false)}>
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
