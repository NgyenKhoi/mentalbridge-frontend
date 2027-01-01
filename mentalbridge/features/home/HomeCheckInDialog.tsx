'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { ApiError } from '@/lib/api/api-error'
import { DailyEmotionCheckIn } from '@/features/emotion-check-in/DailyEmotionCheckIn'
import { getEmotionCheckIn } from '@/features/emotion-check-in/api/browser-emotion-check-in'
import { localDateInTimeZone } from '@/lib/emotion-check-in/presentation'
import styles from './HomeCheckInDialog.module.css'

const shownKey = (accountId: string, localDate: string) =>
  `mb:checkin-prompt:${accountId}:${localDate}`

function alreadyShown(key: string) {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

function markShown(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: the dialog may show again on the next visit today, which is harmless.
  }
}

/**
 * The day's emotion check-in as a dialog for owners of a support plan: it opens on the first dashboard visit of
 * the local day while today has no check-in, so the user does not have to look for the card.
 */
export function HomeCheckInDialog({
  accountId,
  onPersisted,
}: Readonly<{ accountId: string | null; onPersisted: () => void }>) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!accountId) return
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const today = localDateInTimeZone(new Date(), timezone)
    const key = shownKey(accountId, today)
    if (alreadyShown(key)) return
    let live = true
    getEmotionCheckIn(today)
      .then(() => markShown(key))
      .catch((error: unknown) => {
        // Only a confirmed "no check-in today" opens it; a failed read never interrupts the page.
        if (!live || !(error instanceof ApiError && error.status === 404))
          return
        markShown(key)
        setOpen(true)
      })
    return () => {
      live = false
    }
  }, [accountId])

  return (
    <EmotionCheckInDialog
      open={open}
      onOpenChange={setOpen}
      onPersisted={onPersisted}
    />
  )
}

/** Today's check-in card in a dialog; it closes by itself a moment after the save, so Mầm's answer shows first. */
export function EmotionCheckInDialog({
  open,
  onOpenChange: setOpen,
  onPersisted,
  onClosedAfterSave,
  creationTimezone,
}: Readonly<{
  open: boolean
  /** The plan's timezone, when the check-in completes a plan activity (Care matches it). */
  creationTimezone?: string
  onOpenChange: (open: boolean) => void
  onPersisted?: () => void
  /** Runs once the dialog closed itself after a save. */
  onClosedAfterSave?: () => void
}>) {
  const titleId = useId()
  const closeTimer = useRef<number | undefined>(undefined)
  const saved = useRef(false)
  // Mounted only while the dialog shows: a closed copy would repeat the page's own check-in card (same id, same read).
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const unmountCard = useCallback(() => setMounted(false), [])
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  // Anything the user does in the dialog after the save means they are not finished with it.
  const stay = () => window.clearTimeout(closeTimer.current)
  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) {
      window.clearTimeout(closeTimer.current)
      if (saved.current) {
        saved.current = false
        onClosedAfterSave?.()
      }
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={changeOpen}
      onAfterClose={unmountCard}
      labelledBy={titleId}
      className={styles.dialog}
      companion="quiet"
    >
      <div className={styles.head}>
        {/* Not a heading: the check-in card inside carries the page-level heading. */}
        <p id={titleId} className={styles.title}>
          Check-in hôm nay
        </p>
        <button
          type="button"
          className={styles.close}
          aria-label="Đóng"
          onClick={() => changeOpen(false)}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {mounted && (
        <div
          className={styles.card}
          onPointerDownCapture={stay}
          onKeyDownCapture={stay}
          onClickCapture={stay}
          onFocusCapture={stay}
        >
          <DailyEmotionCheckIn
            creationTimezone={creationTimezone}
            onPersisted={() => {
              saved.current = true
              onPersisted?.()
              // Let the saved state and Mầm's reaction show, then step out of the way.
              stay()
              closeTimer.current = window.setTimeout(() => {
                changeOpen(false)
              }, 2200)
            }}
          />
        </div>
      )}
      <button
        type="button"
        className={styles.later}
        onClick={() => changeOpen(false)}
      >
        Để sau
      </button>
    </Dialog>
  )
}
