import { useEffect, useRef } from 'react'
import { t } from '../core/i18n.ts'
import type { Channel, Lang } from '../core/types.ts'

export function Composer({
  lang,
  busy,
  draft,
  onDraft,
  onSubmit,
  onOpenInventory,
  onOpenStatus,
  onOpenMind,
  onOpenMissions,
  channel,
  modelBadge,
  modelTitle,
}: {
  lang: Lang
  busy: boolean
  draft: string
  onDraft: (value: string) => void
  onSubmit: () => void
  onOpenInventory: () => void
  onOpenStatus: () => void
  onOpenMind: () => void
  onOpenMissions?: () => void
  channel: Channel
  modelBadge: string
  modelTitle: string
}) {
  const areaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const node = areaRef.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(node.scrollHeight, 220)}px`
  }, [draft])

  return (
    <div className="composer" data-channel={channel}>
      {channel === 'mind' ? (
        <div className="composer__channel" role="status">
          <span aria-hidden="true">◍</span>
          {t(lang, 'mindOn')} — {t(lang, 'mindHint')}
        </div>
      ) : null}
      {channel === 'scene' ? <p className="composer__free">{t(lang, 'composerFree')}</p> : null}
      <div className="composer__field">
        <textarea
          ref={areaRef}
          value={draft}
          rows={1}
          placeholder={
            channel === 'mind'
              ? lang === 'fa'
                ? 'در ذهنت چه می‌گویی؟'
                : 'What do you say, inside your head?'
              : t(lang, 'composerPlaceholder')
          }
          aria-label={t(lang, 'composerPlaceholder')}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              onSubmit()
            }
          }}
        />
        <button
          type="button"
          className="composer__send"
          onClick={onSubmit}
          disabled={busy || !draft.trim()}
        >
          {busy ? t(lang, 'sending') : t(lang, 'send')}
        </button>
      </div>

      <div className="composer__bar">
        <div className="composer__bar-group">
          <button type="button" className="pill" data-pill="inventory" onClick={onOpenInventory}>
            <span className="pill__glyph" aria-hidden="true">
              ▤
            </span>
            {t(lang, 'inventory')}
          </button>
          <button type="button" className="pill" data-pill="status" onClick={onOpenStatus}>
            <span className="pill__glyph" aria-hidden="true">
              ♥
            </span>
            {t(lang, 'status')}
          </button>
          <button
            type="button"
            className="pill"
            data-pill="mind"
            onClick={onOpenMind}
            data-active={channel === 'mind'}
          >
            <span className="pill__glyph" aria-hidden="true">
              ◍
            </span>
            {t(lang, 'mindButton')}
          </button>
          {onOpenMissions ? (
            <button
              type="button"
              className="pill pill--missions"
              data-pill="missions"
              onClick={onOpenMissions}
            >
              <span className="pill__glyph" aria-hidden="true">
                ❖
              </span>
              {t(lang, 'missions')}
            </button>
          ) : null}
        </div>
        <span className="composer__model" title={modelTitle}>
          {modelBadge}
        </span>
      </div>
    </div>
  )
}
