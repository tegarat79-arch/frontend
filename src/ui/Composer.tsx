import { useEffect, useRef } from 'react'
import { t } from '../core/i18n.ts'
import type { Lang } from '../core/types.ts'

export function Composer({
  lang,
  busy,
  draft,
  onDraft,
  onSubmit,
  onOpenInventory,
  onOpenStatus,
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
    <div className="composer">
      <div className="composer__field">
        <textarea
          ref={areaRef}
          value={draft}
          rows={1}
          placeholder={t(lang, 'composerPlaceholder')}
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
          <button type="button" className="pill" onClick={onOpenInventory}>
            <span className="pill__glyph" aria-hidden="true">
              ▤
            </span>
            {t(lang, 'inventory')}
          </button>
          <button type="button" className="pill" onClick={onOpenStatus}>
            <span className="pill__glyph" aria-hidden="true">
              ♥
            </span>
            {t(lang, 'status')}
          </button>
        </div>
        <span className="composer__model" title={modelTitle}>
          {modelBadge}
        </span>
      </div>
    </div>
  )
}
