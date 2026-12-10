'use client'

import { useId } from 'react'

import type { LookBackChapter } from '@/features/look-back/look-back-chapters'
import styles from '@/features/look-back/LookBack.module.css'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'

import {
  RATING_LABEL,
  decimal,
  moodHalves,
  recovery,
} from './chapter-report-model'

// The Care self-report words, as the user picked them in the close step.
const EXPERIENCE_LABEL = {
  BETTER: 'Dễ chịu hơn trước',
  ABOUT_THE_SAME: 'Gần như không thay đổi',
  MORE_DIFFICULT: 'Khó khăn hơn trước',
  UNSURE: 'Tôi chưa chắc',
} as const

/**
 * A closed 14-day plan chặng in the user's own records: the mood of week one against week two, the recovery of low
 * days, the activity share and the user's own words. No sentence judges the chặng as better or worse: the sources
 * sit side by side (owner decision 2026-12-09). Hidden only when there is nothing at all to show.
 */
export function PlanChapterOutcome({
  chapter,
}: Readonly<{ chapter: LookBackChapter }>) {
  const id = useId()
  const { state } = useCompanionState(useMamAccountId())
  const mood = moodHalves(chapter.days)
  const back = recovery(chapter.days)
  const done = chapter.support.completed
  const share = chapter.helpful
  // Older chặng kept their rating in the companion state; newer ones carry the Care self-report.
  const companionRating = state?.chapters.find(
    (item) =>
      item.startedOn === chapter.startLocalDate &&
      item.kind !== 'STRESS' &&
      item.rating,
  )?.rating
  const own = chapter.selfReport
    ? EXPERIENCE_LABEL[chapter.selfReport.experience]
    : companionRating
      ? RATING_LABEL[companionRating]
      : null
  const helpful =
    share && done !== null && done > 0 && share.helpful <= done ? share : null
  if (!mood && back?.second == null && !helpful && !own) return null
  return (
    <section
      className={styles.part}
      aria-labelledby={id}
      data-page-motion="off"
    >
      <h3 id={id} className={styles.h3}>
        Chặng này qua ghi nhận của bạn
      </h3>
      {mood && (
        <div className={styles.transition}>
          Cảm xúc tuần 1: {decimal(mood.first)} / 5, tuần 2:{' '}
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
      {own && <div className={styles.transition}>Bạn tự thấy: {own}</div>}
    </section>
  )
}
