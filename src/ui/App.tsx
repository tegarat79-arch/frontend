import { useCallback, useEffect, useState } from 'react'
import { resolveLoc } from '../core/engine.ts'
import { dir, t } from '../core/i18n.ts'
import type { ActionCard, Mission } from '../core/types.ts'
import { ActionCards } from './ActionCards.tsx'
import { Composer } from './Composer.tsx'
import { Header } from './Header.tsx'
import { InventoryPanel } from './InventoryPanel.tsx'
import { MindSheet } from './MindSheet.tsx'
import { OriginSheet } from './OriginSheet.tsx'
import { MissionRail } from './MissionRail.tsx'
import { SettingsSheet } from './SettingsSheet.tsx'
import { Sidebar } from './Sidebar.tsx'
import { Sheet } from './Sheet.tsx'
import { StatusPanel } from './StatusPanel.tsx'
import { Thread } from './Thread.tsx'
import { useGame } from './useGame.ts'

type Drawer = 'inventory' | 'status' | 'mind' | 'missions' | 'settings' | null

export function App({ seed }: { seed?: number } = {}) {
  const game = useGame(seed)
  const { lang, state } = game
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [draft, setDraft] = useState('')
  const [highlight, setHighlight] = useState<string | undefined>(undefined)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir(lang)
  }, [lang])

  const submit = useCallback(async () => {
    const text = draft.trim()
    if (!text || game.busy) return
    setDraft('')
    await game.send(text)
  }, [draft, game])

  const pickCard = useCallback(
    async (card: ActionCard) => {
      if (game.busy) return
      setDraft('')
      await game.send(resolveLoc(card.prompt, lang), card)
    },
    [game, lang],
  )

  const jumpTo = useCallback(
    (mission: Mission) => {
      setDraft(game.missionPrompt(mission))
      setDrawer(null)
      document.querySelector<HTMLTextAreaElement>('.composer__field textarea')?.focus()
    },
    [game],
  )

  const modelBadge = game.health.mode === 'model' ? t(lang, 'modelBadge') : t(lang, 'offlineBadge')
  const modelTitle =
    game.health.mode === 'model'
      ? [game.health.provider, game.health.model].filter(Boolean).join(' · ')
      : [t(lang, 'offlineHint'), game.health.detail].filter(Boolean).join(' — ')

  return (
    <div className="app" dir={dir(lang)}>
      {game.originOpen ? (
        <OriginSheet lang={lang} onStart={game.startOrigin} onSkip={game.skipOrigin} />
      ) : null}
      <div className="shell">
        <Sidebar
          lang={lang}
          sessions={game.sessions}
          activeId={game.sessionId}
          health={game.health}
          modelBadge={modelBadge}
          modelTitle={modelTitle}
          onNew={game.newSession}
          onOpen={game.openSession}
          onDelete={game.removeSession}
          onSettings={() => setDrawer('settings')}
          onLang={game.setLang}
        />

        <main className="col col--thread">
          <Header state={state} lang={lang} />
          {game.demo ? (
            // `?demo=1`: say who wrote the turn, in the page, where a screenshot
            // or a reader can see it. An empty spinner is not evidence.
            <p className="demo-verdict" data-source={game.lastSource ?? 'pending'} dir="auto">
              {game.lastSource === 'model'
                ? `این نوبت را مدل نوشت — ${game.health.model ?? 'model'} · ${game.lastMs ?? 0} ms`
                : game.lastSource === 'offline'
                  ? `این نوبت را موتور محلی نوشت${
                      game.lastFallback ?? game.health.detail
                        ? ` — ${game.lastFallback ?? game.health.detail}`
                        : ''
                    }`
                  : 'یک نوبت واقعی در راه است…'}
            </p>
          ) : null}
          <Thread state={state} lang={lang} busy={game.busy} />

          {game.error ? (
            <div className="notice notice--error" role="alert">
              <span>
                <strong>{t(lang, 'errorTitle')}</strong> — {game.error}
              </span>
              <button type="button" className="button button--small" onClick={() => void game.retry()}>
                {t(lang, 'retry')}
              </button>
            </div>
          ) : null}

          {!game.error && game.lastFallback ? (
            <div className="notice notice--warn">
              <span>{t(lang, 'offlineHint')}</span>
            </div>
          ) : null}

          <div className="composer-zone">
            <ActionCards
              cards={state.cards}
              lang={lang}
              disabled={game.busy}
              onPick={(card) => void pickCard(card)}
            />
            <Composer
              lang={lang}
              busy={game.busy}
              draft={draft}
              onDraft={setDraft}
              onSubmit={() => void submit()}
              onOpenInventory={() => setDrawer('inventory')}
              onOpenStatus={() => setDrawer('status')}
              onOpenMind={() => setDrawer('mind')}
              onOpenMissions={() => setDrawer('missions')}
              channel={game.channel}
              modelBadge={modelBadge}
              modelTitle={modelTitle}
            />
          </div>
        </main>

        <aside className="col col--rail" aria-label={t(lang, 'missions')}>
          <MissionRail missions={state.missions} lang={lang} onJump={jumpTo} />
        </aside>
      </div>

      <Sheet
        open={drawer === 'inventory'}
        title={t(lang, 'inventory')}
        lang={lang}
        onClose={() => setDrawer(null)}
      >
        <InventoryPanel
          items={state.inventory}
          lang={lang}
          onInspect={(item) => {
            // Inspection is a scene action, not a UI toggle: the player says it
            // out loud and the world answers with what the hand finds.
            setDrawer(null)
            setDraft(
              lang === 'fa'
                ? `می‌خواهم ${item.name.fa} را باز کنم و ببینم چه وضعی دارد.`
                : `I want to strip the ${item.name.en} and see what state it is in.`,
            )
            requestAnimationFrame(() =>
              document.querySelector<HTMLTextAreaElement>('.composer__field textarea')?.focus(),
            )
          }}
        />
      </Sheet>

      <Sheet
        open={drawer === 'status'}
        title={t(lang, 'status')}
        lang={lang}
        onClose={() => setDrawer(null)}
      >
        <StatusPanel state={state} lang={lang} />
      </Sheet>

      {/* On a phone the rail would eat half the screen, so it becomes a drawer. */}
      <Sheet
        open={drawer === 'missions'}
        title={t(lang, 'missions')}
        lang={lang}
        onClose={() => setDrawer(null)}
      >
        <MissionRail
          missions={state.missions}
          lang={lang}
          onJump={(mission) => {
            setDrawer(null)
            jumpTo(mission)
          }}
        />
      </Sheet>

      <Sheet
        open={drawer === 'mind'}
        title={t(lang, 'mindSpace')}
        lang={lang}
        onClose={() => setDrawer(null)}
      >
        <MindSheet
          state={state}
          lang={lang}
          channel={game.channel}
          onChannel={(next) => {
            game.setChannel(next)
            setDrawer(null)
            document.querySelector<HTMLTextAreaElement>('.composer__field textarea')?.focus()
          }}
          onHighlight={setHighlight}
          {...(highlight ? { highlight } : {})}
        />
      </Sheet>

      <Sheet
        open={drawer === 'settings'}
        title={t(lang, 'settings')}
        lang={lang}
        onClose={() => setDrawer(null)}
      >
        <SettingsSheet
          lang={lang}
          settings={game.settings}
          health={game.health}
          onUpdate={game.updateSettings}
          onRestart={() => {
            game.restart()
            setDrawer(null)
          }}
        />
      </Sheet>
    </div>
  )
}
