'use client'

import { useEffect, useId, useRef, useState } from 'react'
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
  const titleId = useId()
  const closeTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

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
    <Dialog
      open={open}
      onOpenChange={setOpen}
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
          onClick={() => setOpen(false)}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <DailyEmotionCheckIn
        onPersisted={() => {
          onPersisted()
          // Let the saved state and Mầm's reaction show, then step out of the way.
          window.clearTimeout(closeTimer.current)
          closeTimer.current = window.setTimeout(() => setOpen(false), 2200)
        }}
      />
      <button
        type="button"
        className={styles.later}
        onClick={() => setOpen(false)}
      >
        Để sau
      </button>
    </Dialog>
  )
}
