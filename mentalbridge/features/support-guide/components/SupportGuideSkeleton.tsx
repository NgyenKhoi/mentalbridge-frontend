import { Skeleton } from '@/components/ui/Skeleton'

import styles from './support-guide-skeleton.module.css'

/**
 * The Guide page's own shape while it loads or is being made: steps, the meaning hero, two resource
 * cards and the score pair. Making a Guide waits on Content and the phrasing service (a few seconds).
 */
export function SupportGuideSkeleton({
  preparing,
}: Readonly<{ preparing: boolean }>) {
  return (
    // No aria-busy here: it would mute the status line; the shapes are aria-hidden.
    <div className={styles.root}>
      <p className={styles.status} role="status">
        {preparing
          ? 'Đang tạo gợi ý hỗ trợ từ kết quả mới nhất của bạn. Việc này mất vài giây.'
          : 'Đang tải gợi ý hỗ trợ của bạn…'}
      </p>
      <div className={styles.steps} aria-hidden="true">
        {[0, 1, 2].map((step) => (
          <div key={step} className={styles.step}>
            <Skeleton className={styles.stepDot} />
            <div className={styles.stepText}>
              <Skeleton width="72%" height={14} />
              <Skeleton width="48%" height={11} />
            </div>
          </div>
        ))}
      </div>
      <div className={styles.hero} aria-hidden="true">
        <span
          className={styles.heroLine}
          style={{ width: '68%', height: 34 }}
        />
        <div className={styles.heroPills}>
          <span className={styles.heroPill} />
          <span className={styles.heroPill} />
        </div>
        <span className={styles.heroLine} style={{ width: '82%' }} />
        <span className={styles.heroLine} style={{ width: '58%' }} />
        <span className={styles.heroButton} />
      </div>
      <div className={styles.section} aria-hidden="true">
        <Skeleton width={220} height={22} />
        <div className={styles.cards}>
          {[0, 1].map((card) => (
            <div key={card} className={styles.card}>
              <Skeleton className={styles.cardIcon} />
              <Skeleton width="64%" height={18} />
              <Skeleton width="92%" height={12} />
              <Skeleton width="78%" height={12} />
              <Skeleton className={styles.cardButton} />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.section} aria-hidden="true">
        <Skeleton width={300} height={22} />
        <div className={styles.cards}>
          {[0, 1].map((score) => (
            <div key={score} className={styles.score}>
              <Skeleton width="56%" height={16} />
              <Skeleton width={48} height={20} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
