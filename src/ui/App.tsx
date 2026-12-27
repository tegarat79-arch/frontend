import { useCallback, useEffect, useRef, useState } from 'react'
import { resolveLoc } from '../core/engine.ts'
import { dir, num, t } from '../core/i18n.ts'
import {
  RAIL_MAX,
  RAIL_MIN,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  clampWidth,
  loadLayout,
  saveLayout,
} from '../core/layout.ts'
import type { Layout } from '../core/layout.ts'
import type { ActionCard, Mission } from '../core/types.ts'
import { ActionCards } from './ActionCards.tsx'
import { Composer } from './Composer.tsx'
import { IconChevronLeft, IconChevronRight } from './icons.tsx'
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

type Drawer = 'inventory' | 'status' | 'mind' | 'events' | 'settings' | null

export function App({ seed }: { seed?: number } = {}) {
  const game = useGame(seed)
  const { lang, state } = game
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [layout, setLayoutState] = useState<Layout>(loadLayout)

  const setLayout = useCallback((next: Layout) => {
    setLayoutState(next)
    saveLayout(next)
  }, [])

  /**
   * Dragging a column's inner edge.
   *
   * Pointer capture rather than window listeners: the pointer keeps reporting to
   * the handle even when it leaves the handle's two pixels, which is what makes a
   * splitter feel like a splitter instead of a target you have to chase.
   */
  const dragRef = useRef<{ side: 'sidebar' | 'rail'; startX: number; start: number } | undefined>(undefined)

  const startDrag = useCallback(
    (side: 'sidebar' | 'rail') => (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault()
      ;(event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId)
      dragRef.current = {
        side,
        startX: event.clientX,
        start: side === 'sidebar' ? layout.sidebar : layout.rail,
      }
    },
    [layout.rail, layout.sidebar],
  )

  const onDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current
      if (!drag) return
      const dx = event.clientX - drag.startX
      // The sidebar sits on the left, so dragging right widens it; the rail sits
      // on the right, so dragging left widens that one.
      if (drag.side === 'sidebar') {
        setLayout({ ...layout, sidebar: clampWidth(drag.start + dx, SIDEBAR_MIN, SIDEBAR_MAX) })
      } else {
        setLayout({ ...layout, rail: clampWidth(drag.start - dx, RAIL_MIN, RAIL_MAX) })
      }
    },
    [layout, setLayout],
  )

  const endDrag = useCallback(() => {
    dragRef.current = undefined
  }, [])

  const resizeBy = useCallback(
    (side: 'sidebar' | 'rail', delta: number) => {
      if (side === 'sidebar') {
        setLayout({ ...layout, sidebar: clampWidth(layout.sidebar + delta, SIDEBAR_MIN, SIDEBAR_MAX) })
      } else {
        setLayout({ ...layout, rail: clampWidth(layout.rail + delta, RAIL_MIN, RAIL_MAX) })
      }
    },
    [layout, setLayout],
  )
  const [draft, setDraft] = useState('')
  /** What the last export/import did, under the shelf. */
  const [transfer, setTransfer] = useState<string>()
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
  /**
   * Why there is no story, in one place.
   *
   * A turn that failed carries its own reason; a probe that failed does not — but
   * both mean the same thing to the player, and both need the same two buttons.
   */
  const connectionIssue =
    game.error ??
    (game.probed && game.health.mode === 'offline'
      ? game.health.detail ?? t(lang, 'offlineHint')
      : undefined)
  const modelTitle =
    game.health.mode === 'model'
      ? [game.health.provider, game.health.model].filter(Boolean).join(' · ')
      : [t(lang, 'offlineHint'), game.health.detail].filter(Boolean).join(' — ')

  return (
    <div className="app" dir={dir(lang)}>
      {game.originOpen ? (
        <OriginSheet
          lang={lang}
          savedRuns={game.sessions.length}
          runs={game.sessions}
          onStart={game.startOrigin}
          onSkip={game.skipOrigin}
          onOpenRun={game.openSession}
        />
      ) : null}
      <div
        className="shell"
        data-sidebar={layout.sidebarOpen ? 'open' : 'closed'}
        data-rail={layout.railOpen ? 'open' : 'closed'}
        style={
          {
            '--sidebar-w': `${layout.sidebar}px`,
            '--rail-w': `${layout.rail}px`,
          } as React.CSSProperties
        }
      >
        {/* A collapsed column leaves a control where its edge was: closing a panel
            you cannot reopen is a trap, not a layout. */}
        {layout.sidebarOpen ? null : (
          <button
            type="button"
            className="iconbutton iconbutton--small sidebar-reopen"
            onClick={() => setLayout({ ...layout, sidebarOpen: true })}
            aria-label={t(lang, 'expandSidebar')}
            title={t(lang, 'expandSidebar')}
          >
            <IconChevronRight size={15} />
          </button>
        )}

        {layout.sidebarOpen ? (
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
            onExport={() => {
              const count = game.exportRuns()
              setTransfer(
                count
                  ? `${num(lang, count)} ${t(lang, 'runsExported')}`
                  : t(lang, 'importNothing'),
              )
            }}
            onImport={(file) => {
              void game.importRuns(file).then((result) => {
                setTransfer(
                  result.imported
                    ? `${num(lang, result.imported)} ${t(lang, 'runsImported')}`
                    : t(lang, 'importNothing'),
                )
              })
            }}
            {...(transfer ? { transfer } : {})}
            onSettings={() => setDrawer('settings')}
            onLang={game.setLang}
            onCollapse={() => setLayout({ ...layout, sidebarOpen: false })}
          />
        ) : null}

        {layout.sidebarOpen ? (
          <div
            className="splitter splitter--sidebar"
            role="separator"
            aria-orientation="vertical"
            aria-label={t(lang, 'resizeHint')}
            aria-valuenow={layout.sidebar}
            tabIndex={0}
            onPointerDown={startDrag('sidebar')}
            onPointerMove={onDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') resizeBy('sidebar', 16)
              if (event.key === 'ArrowLeft') resizeBy('sidebar', -16)
            }}
          />
        ) : null}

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
          <Thread
            state={state}
            lang={lang}
            busy={game.busy}
            opening={game.opening}
            probing={!game.probed}
          />

          {connectionIssue ? (
            <div className="notice notice--offline" role="alert">
              <div className="notice__body">
                <strong>{t(lang, 'noNarratorTitle')}</strong>
                <p>{t(lang, 'noNarratorBody')}</p>
                <p className="notice__detail" dir="auto">
                  {connectionIssue}
                </p>
              </div>
              <div className="notice__actions">
                <button type="button" className="button button--small" onClick={() => void game.retry()}>
                  {t(lang, 'retry')}
                </button>
                <button
                  type="button"
                  className="button button--small button--quiet"
                  onClick={() => setDrawer('settings')}
                >
                  {t(lang, 'openSettings')}
                </button>
              </div>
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
              onOpenEvents={() => setDrawer('events')}
              channel={game.channel}
            />
          </div>
        </main>

        {layout.railOpen ? (
          <>
            <div
              className="splitter splitter--rail"
              role="separator"
              aria-orientation="vertical"
              aria-label={t(lang, 'resizeHint')}
              aria-valuenow={layout.rail}
              tabIndex={0}
              onPointerDown={startDrag('rail')}
              onPointerMove={onDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') resizeBy('rail', 16)
                if (event.key === 'ArrowRight') resizeBy('rail', -16)
              }}
            />
            <aside className="col col--rail" aria-label={t(lang, 'events')}>
              <div className="col__head">
                <button
                  type="button"
                  className="iconbutton iconbutton--small"
                  onClick={() => setLayout({ ...layout, railOpen: false })}
                  aria-label={t(lang, 'collapseSidebar')}
                  title={t(lang, 'collapseSidebar')}
                >
                  <IconChevronRight size={15} />
                </button>
              </div>
              <MissionRail missions={state.missions} lang={lang} onJump={jumpTo} />
            </aside>
          </>
        ) : (
          <button
            type="button"
            className="iconbutton iconbutton--small rail-reopen"
            onClick={() => setLayout({ ...layout, railOpen: true })}
            aria-label={t(lang, 'expandRail')}
            title={t(lang, 'expandRail')}
          >
            <IconChevronLeft size={15} />
          </button>
        )}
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
        open={drawer === 'events'}
        title={t(lang, 'railSheet')}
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
