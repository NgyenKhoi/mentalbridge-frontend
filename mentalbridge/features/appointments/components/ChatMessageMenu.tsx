'use client'

import { Flag, MoreVertical, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import styles from './ChatMessageMenu.module.css'

const MENU_WIDTH = 188
const MENU_HEIGHT = 60

type Placement = Readonly<{ top: number; left: number }>

/**
 * One three-dot button beside a chat bubble with a single action: delete your own message or report
 * someone else's. The menu is fixed-positioned from the button so the scrolling thread never clips it.
 */
export function ChatMessageMenu({
  action,
  busy,
  onSelect,
}: Readonly<{
  action: 'delete' | 'report'
  busy: boolean
  onSelect: () => void
}>) {
  const [placement, setPlacement] = useState<Placement | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const open = placement !== null
  const label = action === 'delete' ? 'Xóa tin nhắn' : 'Báo cáo tin nhắn'

  function show() {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const below = rect.bottom + MENU_HEIGHT + 8 < window.innerHeight
    setPlacement({
      top: below ? rect.bottom + 4 : rect.top - MENU_HEIGHT - 4,
      left: Math.max(
        8,
        Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8),
      ),
    })
  }

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const close = (restoreFocus: boolean) => {
      setPlacement(null)
      if (restoreFocus) triggerRef.current?.focus()
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
      } else if (event.key === 'Tab') close(false)
      else if (
        ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) &&
        menuRef.current
      ) {
        event.preventDefault()
        const items = [
          ...menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ]
        const at = items.indexOf(document.activeElement as HTMLElement)
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
                items.length
        items[next]?.focus()
      }
    }
    const pointerdown = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      )
        close(false)
    }
    const dismiss = () => close(false)
    document.addEventListener('keydown', keydown)
    document.addEventListener('pointerdown', pointerdown)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('keydown', keydown)
      document.removeEventListener('pointerdown', pointerdown)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])

  return (
    <div className={styles.wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label="Tùy chọn tin nhắn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-busy={busy || undefined}
        onClick={() => {
          if (busy) return
          if (open) setPlacement(null)
          else show()
        }}
      >
        <MoreVertical size={18} aria-hidden="true" />
      </button>
      {placement && (
        <div
          ref={menuRef}
          id={menuId}
          className={styles.menu}
          role="menu"
          aria-label="Tùy chọn tin nhắn"
          style={{ top: placement.top, left: placement.left }}
        >
          <button
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              setPlacement(null)
              // The dialog opened by onSelect returns focus to whatever holds it now: keep that the trigger.
              triggerRef.current?.focus()
              onSelect()
            }}
          >
            {action === 'delete' ? (
              <Trash2 size={16} aria-hidden="true" />
            ) : (
              <Flag size={16} aria-hidden="true" />
            )}
            {label}
          </button>
        </div>
      )}
    </div>
  )
}
