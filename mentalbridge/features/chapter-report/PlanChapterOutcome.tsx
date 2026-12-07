'use client'

import { useId } from 'react'

import type { LookBackChapter } from '@/features/look-back/look-back-chapters'
import styles from '@/features/look-back/LookBack.module.css'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'

import {
  PLAN_VERDICT_SENTENCE,
  RATING_LABEL,
  decimal,
  moodHalves,
  planVerdict,
  recovery,
} from './chapter-report-model'

/**
 * "Bạn có khá hơn không?" for a closed 14-day plan chặng: one sentence from the screening direction and the mood of
 * week one against week two, then the numbers behind it. The activity share stays even when no verdict can be drawn;
 * hidden only when there is nothing at all to show.
 */
export function PlanChapterOutcome({
  chapter,
}: Readonly<{ chapter: LookBackChapter }>) {
  const id = useId()
  const { state } = useCompanionState(useMamAccountId())
  const verdict = planVerdict(chapter)
  const mood = moodHalves(chapter.days)
  const back = recovery(chapter.days)
  const done = chapter.support.completed
  const share = chapter.helpful
  const rating = state?.chapters.find(
    (item) =>
      item.startedOn === chapter.startLocalDate &&
      item.kind !== 'STRESS' &&
      item.rating,
  )?.rating
  const helpful =
    share && done !== null && done > 0 && share.helpful <= done ? share : null
  if (verdict === 'UNKNOWN' && !helpful && !rating) return null
  return (
    <section
      className={styles.part}
      aria-labelledby={id}
      data-page-motion="off"
    >
      <h3 id={id} className={styles.h3}>
        Bạn có khá hơn không?
      </h3>
      {verdict !== 'UNKNOWN' && (
        <div className={styles.transition}>
          {PLAN_VERDICT_SENTENCE[verdict]}
        </div>
      )}
      {mood && (
        <div className={styles.transition}>
          Cảm xúc tuần 1 → tuần 2: {decimal(mood.first)} →{' '}
          {decimal(mood.second)} / 5
        </div>
      )}
      {back?.second != null && (
        <div className={styles.transition}>
          Sau một ngày nặng, bạn cần khoảng {decimal(back.second)} ngày để ổn
          lại
          {back.first != null ? ` (tuần trước ${decimal(back.first)})` : ''}.
        </div>
      )}
      {helpful && done !== null && (
        <div className={styles.transition}>
          Việc giúp được bạn: {helpful.helpful}/{done}
          {helpful.rated < done
            ? ` (còn ${done - helpful.rated} việc chưa đánh giá)`
            : ''}
        </div>
      )}
      {rating && (
        <div className={styles.transition}>
          Bạn tự thấy: {RATING_LABEL[rating]}
        </div>
      )}
    </section>
  )
}
