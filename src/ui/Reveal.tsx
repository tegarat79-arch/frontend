/**
 * Hover / focus / long-press disclosure.
 *
 * The brief asks for "hold to read the description", which on a phone means
 * press-and-hold and on a desktop means hover. One primitive serves both, plus
 * `aria-expanded` so the same content is reachable by keyboard.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'

const HOLD_MS = 320

export interface RevealProps {
  children: (controls: {
    open: boolean
    id: string
    handlers: {
      onPointerEnter: () => void
      onPointerLeave: () => void
      onPointerDown: () => void
      onPointerUp: () => void
      onPointerCancel: () => void
      onFocus: () => void
      onBlur: () => void
      onClick: () => void
      onKeyDown: (event: React.KeyboardEvent) => void
    }
  }) => ReactNode
  /** Click toggles too; disable for cards whose click performs an action. */
  toggleOnClick?: boolean
  onLongPress?: () => void
}

export function Reveal({ children, toggleOnClick = false, onLongPress }: RevealProps) {
  const [open, setOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const id = useId()

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = undefined
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const handlers = {
    onPointerEnter: () => {
      if (window.matchMedia?.('(hover: hover)').matches) setOpen(true)
    },
    onPointerLeave: () => {
      clearTimer()
      if (window.matchMedia?.('(hover: hover)').matches) setOpen(false)
    },
    onPointerDown: () => {
      clearTimer()
      timer.current = setTimeout(() => {
        setOpen(true)
        onLongPress?.()
      }, HOLD_MS)
    },
    onPointerUp: () => clearTimer(),
    onPointerCancel: () => {
      clearTimer()
      setOpen(false)
    },
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
    onClick: () => {
      clearTimer()
      if (toggleOnClick) setOpen((value) => !value)
      else setOpen(false)
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
      if (event.key === 'Enter' || event.key === ' ') {
        if (toggleOnClick) {
          event.preventDefault()
          setOpen((value) => !value)
        }
      }
    },
  }

  return <>{children({ open, id, handlers })}</>
}

/** Small popover body shared by cards and rail entries. */
export function RevealPanel({
  id,
  open,
  children,
  align = 'start',
}: {
  id: string
  open: boolean
  children: ReactNode
  align?: 'start' | 'end'
}) {
  if (!open) return null
  return (
    <div className="reveal" id={id} role="tooltip" data-align={align}>
      {children}
    </div>
  )
}
