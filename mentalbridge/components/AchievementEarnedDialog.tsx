'use client'

import { Flower2 } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { Dialog } from '@/components/ui/Dialog'
import { noteAchievementNoticeShown } from '@/features/achievements/achievement-celebration'
import type { Notification } from '@/features/notifications/api/browser-notifications'
import styles from './AchievementEarnedDialog.module.css'

// The notice dialog is the one celebration of this unlock; the gallery's own
// localStorage celebration is told to stand down (see noteAchievementNoticeShown).
export default function AchievementEarnedDialog({
  notice,
  onDone,
}: {
  notice: Notification
  /** `viewed` is true when the user chose "Xem thành tựu". */
  onDone: (viewed: boolean) => void
}) {
  const [open, setOpen] = useState(true)
  const viewed = useRef(false)
  const headingId = useId()
  const nameId = useId()
  // Dialog restarts its close timer when onAfterClose changes: keep it stable.
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  const afterClose = useCallback(() => done.current(viewed.current), [])
  useEffect(() => noteAchievementNoticeShown(), [])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false)
      }}
      labelledBy={headingId}
      describedBy={nameId}
      onAfterClose={afterClose}
    >
      <div className={styles.body}>
        <Flower2
          className={styles.flower}
          size={56}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <h2 id={headingId} className={styles.heading}>
          {notice.title}
        </h2>
        <strong id={nameId} className={styles.name}>
          {notice.body}
        </strong>
        <div className={styles.actions}>
          <Link
            href={notice.action?.href ?? '/achievements'}
            className={styles.primary}
            onClick={() => {
              viewed.current = true
              setOpen(false)
            }}
          >
            Xem thành tựu
          </Link>
          <button
            type="button"
            className={styles.later}
            onClick={() => setOpen(false)}
          >
            Để sau
          </button>
        </div>
      </div>
    </Dialog>
  )
}
