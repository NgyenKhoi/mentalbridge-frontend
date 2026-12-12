'use client'

import Link from 'next/link'
import { useId } from 'react'

import {
  STRESS_CHAPTER_DAYS,
  activeStressChapter,
  chapterDay,
} from '@/features/chapter-report/chapter-report-model'
import { localToday } from '@/features/mam/companion-copy'
import { useCompanionState } from '@/features/mam/use-companion-state'

import styles from './HomeStressEntry.module.css'
import {
  STRESS_HREF,
  TOOL_LABEL,
  bestTool,
  quickStressHref,
} from './stress-model'

/** "Đang căng?" on Home, for every plan: the session needs no screening. After two sessions that helped, one more link runs the tool that helped most. */
export function HomeStressEntry({
  accountId,
}: Readonly<{ accountId: string | null }>) {
  const id = useId()
  const { state } = useCompanionState(accountId)
  const tool = state ? bestTool(state.sessions) : null
  const today = localToday()
  const chapter = state ? activeStressChapter(state.chapters, today) : null
  const day = chapter ? chapterDay(chapter.startedOn, today) : 0
  const done = chapter
    ? (state?.sessions ?? []).filter(
        (item) => item.after !== null && item.localDate >= chapter.startedOn,
      ).length
    : 0
  const ready = day >= STRESS_CHAPTER_DAYS
  return (
    <section className={styles.entry} aria-labelledby={id}>
      <div className={styles.copy}>
        <h2 className={styles.title} id={id}>
          {chapter
            ? `Chặng gỡ stress · ngày ${Math.min(day, STRESS_CHAPTER_DAYS)}/${STRESS_CHAPTER_DAYS}`
            : 'Đang căng?'}
        </h2>
        <p className={styles.line}>
          {!chapter
            ? 'Gỡ cùng Mầm 3 phút: đo, xả, thở rồi đo lại.'
            : ready
              ? 'Hết 7 ngày rồi. Trả lời 5 câu để xem phiếu chặng.'
              : done > 0
                ? `Đã gỡ ${done} lần trong chặng này.`
                : 'Chưa gỡ lần nào trong chặng này.'}
        </p>
      </div>
      <div className={styles.actions}>
        {chapter && ready ? (
          <Link className={styles.go} href={`/chang/${chapter.startedOn}`}>
            Xem phiếu
          </Link>
        ) : (
          <Link className={styles.go} href={STRESS_HREF}>
            {chapter ? 'Gỡ hôm nay' : 'Gỡ ngay'}
          </Link>
        )}
        {tool && (
          <Link className={styles.quick} href={quickStressHref(tool)}>
            Cứu nguy 2 phút · {TOOL_LABEL[tool]}
          </Link>
        )}
      </div>
    </section>
  )
}
