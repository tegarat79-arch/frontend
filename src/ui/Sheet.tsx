import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { t } from '../core/i18n.ts'
import type { Lang } from '../core/types.ts'
import { IconClose } from './icons.tsx'

export function Sheet({
  open,
  title,
  lang,
  onClose,
  children,
}: {
  open: boolean
  title: string
  lang: Lang
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sheet-layer" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sheet__head">
          <h2>{title}</h2>
          <button type="button" className="sheet__close" onClick={onClose} aria-label={t(lang, 'close')}>
            <IconClose size={14} />
          </button>
        </header>
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  )
}
