'use client'

import { TrendingUp } from 'lucide-react'
import { useId, type CSSProperties } from 'react'

import styles from '@/features/look-back/ChapterDetail.module.css'
import type { LookBackChapter } from '@/features/look-back/look-back-chapters'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'

import {
  RATING_LABEL,
  decimal,
  moodHalves,
  recovery,
  signedChange,
} from './chapter-report-model'

// The Care self-report words, as the user picked them in the close step.
const EXPERIENCE_LABEL = {
  BETTER: 'Dễ chịu hơn trước',
  ABOUT_THE_SAME: 'Gần như không thay đổi',
  MORE_DIFFICULT: 'Khó khăn hơn trước',
  UNSURE: 'Tôi chưa chắc',
} as const

function BarRow({
  label,
  share,
  text,
  tone,
}: Readonly<{ label: string; share: number; text: string; tone: string }>) {
  return (
    <div className={styles.row}>
      <div className={styles.rowLabel}>{label}</div>
      <div className={styles.track} aria-hidden="true">
        <div
          className={`${styles.fill} ${tone}`}
          style={{ width: `${Math.min(100, share * 100)}%` }}
        />
      </div>
      <div className={styles.rowValue}>{text}</div>
    </div>
  )
}

/**
 * A closed 14-day plan chặng in the user's own records: the mood of week one against week two, the recovery of low
 * days, the activity share and the user's own words. No sentence judges the chặng as better or worse: the sources
 * sit side by side (owner decision 2026-12-09), and every change pill is neutral in colour. Hidden only when there is
 * nothing at all to show.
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
  // Gap in tenths of a day on the rounded values shown, so a pill never says "0,0 ngày".
  const gap =
    back?.second != null && back.first != null
      ? Math.round(back.second * 10) - Math.round(back.first * 10)
      : null
  const longest = Math.max(back?.first ?? 0, back?.second ?? 0, 1)
  return (
    <section
      className={`${styles.surface} ${styles.rise}`}
      style={{ '--rr-i': 1 } as CSSProperties}
      aria-labelledby={id}
      data-page-motion="off"
    >
      <div className={styles.surfaceHead}>
        <div className={styles.titleGroup}>
          <div className={styles.iconTile} aria-hidden="true">
            <TrendingUp size={17} />
          </div>
          <h3 id={id} className={styles.surfaceTitle}>
            Chặng này qua ghi nhận của bạn
          </h3>
        </div>
        {mood && <div className={styles.surfaceMeta}>Tuần 1 và tuần 2</div>}
      </div>
      {mood && (
        <div className={styles.block}>
          <div className={styles.blockHead}>
            <h4 className={styles.blockTitle}>Cảm xúc trung bình</h4>
            <div className={styles.pill}>
              {signedChange(mood.first, mood.second)} điểm
            </div>
          </div>
          <div className={styles.rows}>
            <BarRow
              label="Tuần 1"
              share={mood.first / 5}
              text={`${decimal(mood.first)} / 5`}
              tone={styles.fillWeek1}
            />
            <BarRow
              label="Tuần 2"
              share={mood.second / 5}
              text={`${decimal(mood.second)} / 5`}
              tone={styles.fillWeek2}
            />
          </div>
        </div>
      )}
      {back?.second != null && (
        <div className={styles.block}>
          <div className={styles.blockHead}>
            <h4 className={styles.blockTitle}>
              Thời gian ổn lại sau một ngày nặng
            </h4>
            {gap !== null && (
              <div className={styles.pill}>
                {gap < 0
                  ? `Nhanh hơn ${decimal(-gap / 10)} ngày`
                  : gap > 0
                    ? `Chậm hơn ${decimal(gap / 10)} ngày`
                    : 'Như tuần trước'}
              </div>
            )}
          </div>
          <div className={styles.rows}>
            {back.first != null && (
              <BarRow
                label="Tuần trước"
                share={back.first / longest}
                text={`${decimal(back.first)} ngày`}
                tone={styles.fillBefore}
              />
            )}
            <BarRow
              label="Tuần này"
              share={back.second / longest}
              text={`${decimal(back.second)} ngày`}
              tone={styles.fillNow}
            />
          </div>
        </div>
      )}
      {helpful && done !== null && (
        <div className={styles.helpfulLine}>
          Việc giúp được bạn: {helpful.helpful}/{done}
          {helpful.rated < done
            ? ` (còn ${done - helpful.rated} việc chưa đánh giá)`
            : ''}
        </div>
      )}
      {own && (
        <div className={styles.own}>
          <div className={styles.ownLabel}>Bạn tự thấy:</div>
          <div className={styles.ownChip}>{own}</div>
        </div>
      )}
    </section>
  )
}
