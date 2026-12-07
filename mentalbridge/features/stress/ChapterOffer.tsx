'use client'

import Link from 'next/link'
import type { Ref } from 'react'

import { Button } from '@/components/ui/Button'

import styles from './StressSession.module.css'
import { StepHeading } from './StressSteps'

/** After a session that went well enough: invite the user to a 7-day chặng. "Để sau" only hides it for this visit. */
export function ChapterOffer({
  onStart,
  onLater,
}: Readonly<{ onStart: () => void; onLater: () => void }>) {
  return (
    <div className={styles.offer}>
      <h2 className={styles.offerTitle}>Đi cùng Mầm 7 ngày?</h2>
      <p className={styles.offerLine}>
        Mỗi ngày gỡ một lần như vầy. Hết 7 ngày, bạn có một phiếu cho thấy mình
        đã khác đi ra sao.
      </p>
      <div className={styles.actions}>
        <Button
          className={`${styles.primary} ${styles.press}`}
          onClick={onStart}
        >
          Bắt đầu 7 ngày
        </Button>
        <button
          type="button"
          className={`${styles.link} ${styles.press}`}
          onClick={onLater}
        >
          Để sau
        </button>
      </div>
    </div>
  )
}

export function ChapterStarted({
  headingRef,
}: Readonly<{ headingRef: Ref<HTMLHeadingElement> }>) {
  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>
        Chặng 7 ngày bắt đầu rồi.
      </StepHeading>
      <p className={styles.resultLine}>
        Mỗi ngày gỡ một lần. Hết 7 ngày, Mầm sẽ nhắc bạn xem phiếu chặng.
      </p>
      <div className={styles.actions}>
        <Link className={`${styles.primary} ${styles.press}`} href="/dashboard">
          Về trang chủ
        </Link>
      </div>
    </div>
  )
}
