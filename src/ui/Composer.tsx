import { useEffect, useRef } from 'react'
import { t } from '../core/i18n.ts'
import { IconArrowUp, IconLayers, IconPulse, IconSpark, IconTarget } from './icons.tsx'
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
}) {
  const areaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const node = areaRef.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(Math.max(node.scrollHeight, 26), 180)}px`
  }, [draft])

  return (
    <div className="composer" data-channel={channel}>
      {channel === 'mind' ? (
        <div className="composer__channel" role="status">
          <IconSpark size={14} />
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
        {/* One container: the words and the tools that act on them belong to the
            same object, the way a chat client draws it. */}
        <div className="composer__bar">
          <div className="composer__bar-group">
            <button type="button" className="pill" data-pill="inventory" onClick={onOpenInventory}>
              <IconLayers size={14} />
              {t(lang, 'inventory')}
            </button>
            <button type="button" className="pill" data-pill="status" onClick={onOpenStatus}>
              <IconPulse size={14} />
              {t(lang, 'status')}
            </button>
            <button
              type="button"
              className="pill"
              data-pill="mind"
              onClick={onOpenMind}
              data-active={channel === 'mind'}
            >
              <IconSpark size={14} />
              {t(lang, 'mindButton')}
            </button>
            {onOpenMissions ? (
              <button
                type="button"
                className="pill pill--missions"
                data-pill="missions"
                onClick={onOpenMissions}
              >
                <IconTarget size={14} />
                {t(lang, 'missions')}
              </button>
            ) : null}
          </div>

          <button
            type="button"
            className="composer__send"
            onClick={onSubmit}
            disabled={busy || !draft.trim()}
            aria-label={busy ? t(lang, 'sending') : t(lang, 'send')}
            title={busy ? t(lang, 'sending') : t(lang, 'send')}
            data-busy={busy || undefined}
          >
            <IconArrowUp size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
