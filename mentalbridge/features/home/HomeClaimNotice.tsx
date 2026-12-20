'use client'

import { ClipboardCheck } from 'lucide-react'
import Link from 'next/link'
import { useId, useState } from 'react'

import { Dialog } from '@/components/ui/Dialog'

import styles from './HomeClaimNotice.module.css'

/**
 * Shown once per dashboard visit while a screening done before sign-up waits for a Care profile:
 * Care saves nothing until the profile exists, so the user is sent to the profile step of the screening flow.
 */
export function HomeClaimNotice() {
  const [open, setOpen] = useState(true)
  const headingId = useId()
  const bodyId = useId()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false)
      }}
      labelledBy={headingId}
      describedBy={bodyId}
    >
      <div className={styles.body}>
        <ClipboardCheck
          className={styles.mark}
          size={48}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <h2 id={headingId} className={styles.heading}>
          Bài sàng lọc bạn vừa làm đang chờ
        </h2>
        <div id={bodyId} className={styles.copy}>
          <p>
            Hoàn thiện hồ sơ cơ bản để lưu kết quả vào tài khoản và xem ý nghĩa
            của nó.
          </p>
          <p className={styles.note}>Kết quả chỉ được giữ tạm trong vài giờ.</p>
        </div>
        <div className={styles.actions}>
          <Link
            href="/initial-check"
            className={styles.primary}
            onClick={() => setOpen(false)}
          >
            Hoàn thiện hồ sơ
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
