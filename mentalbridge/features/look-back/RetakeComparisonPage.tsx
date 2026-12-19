'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { ReassessmentReview } from '@/features/assessment/components/ReassessmentReview'
import { getHomeNextStep } from '@/features/home/browser-home-next-step'

import styles from './view/LookBackView.module.css'

/**
 * The newest retake set beside the one before, with the self-report form, reachable again after the
 * retake flow is left (a reload at the result step never reached its review).
 */
export function RetakeComparisonPage() {
  // undefined while unknown: the review then keeps the plan wording out until it is known.
  const [withPlan, setWithPlan] = useState<boolean>()

  useEffect(() => {
    const controller = new AbortController()
    getHomeNextStep(controller.signal)
      .then((home) => setWithPlan(home.plan != null))
      .catch(() => {
        // Unknown plan: the review shows the neutral wording and the Guide stays the next step.
      })
    return () => controller.abort()
  }, [])

  return (
    <div className={styles.page}>
      <header
        className={`${styles.pageHeader} ${styles.comparisonHeader}`}
        data-user-page-header
        data-user-page-heading
      >
        <span data-user-page-kicker>Hành trình 14 ngày</span>
        <h1 className={styles.pageTitle}>Kết quả làm lại</h1>
        <p className={styles.pageSubtitle}>
          Lần sàng lọc mới đặt cạnh lần trước, cùng những gì bạn đã chia sẻ.
        </p>
      </header>
      <ReassessmentReview
        withPlan={withPlan}
        footer={
          withPlan ? (
            <>
              <Link
                href="/support-plan?review=open"
                className={styles.duePrimaryButton}
              >
                Chọn kế hoạch tiếp theo →
              </Link>
              <Link href="/support-guides" className="rr-link">
                Xem gợi ý hỗ trợ mới
              </Link>
            </>
          ) : (
            <>
              <Link href="/support-guides" className={styles.duePrimaryButton}>
                Xem gợi ý hỗ trợ mới →
              </Link>
              <Link href="/nhin-lai" className="rr-link">
                Về Nhìn lại
              </Link>
            </>
          )
        }
      />
    </div>
  )
}
