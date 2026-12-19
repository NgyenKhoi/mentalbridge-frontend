'use client'

import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  CircleSlash,
  Clock,
  HeartPulse,
  MessageCircle,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'

import { Skeleton } from '@/components/ui/Skeleton'
import { Dialog } from '@/components/ui/Dialog'
import { getEmotionCheckIn } from '@/features/emotion-check-in/api/browser-emotion-check-in'
import {
  getCurrentSupportPlanActions,
  getSupportPlanActionOccurrences,
} from '@/features/support-plan/api/browser-support-plan-actions'
import { planActions } from '@/features/support-plan/workspace/workspace-model'
import type { EmotionCheckIn } from '@/lib/emotion-check-in/contract'

import {
  activitiesOf,
  activityStateLabel,
  clockOf,
  factorsOf,
  helpfulnessCopy,
  timelineOf,
  type DayActivity,
} from './day-detail'
import { dayMonth, moodLabel, moodTone, weekdayOf } from '../look-back-copy'
import type { MapStation } from './journey-map-layout'
import type { ChapterDayEntry } from './look-back-view-model'
import styles from './JourneyMap.module.css'

type Tab = 'overview' | 'timeline'
type Details =
  | Readonly<{ phase: 'loading' }>
  | Readonly<{
      phase: 'ready'
      /** null: the plan could not be read for this day. */
      activities: DayActivity[] | null
      checkIn: EmotionCheckIn | null
    }>

const NO_MOOD = { color: '#5D6D62', soft: '#EEF2EE' }

type Titles = ReadonlyMap<string, string>

/** Occurrences carry no title; without the plan they keep a generic one. */
const loadTitles = (): Promise<Titles> =>
  getCurrentSupportPlanActions().then(
    (plan) =>
      new Map(
        planActions(plan).flatMap(({ actionId, presentation }) =>
          presentation?.title ? [[actionId, presentation.title]] : [],
        ),
      ),
    () => new Map(),
  )

/** One request pair per day; reopening a day reads the cache. */
async function loadDetails(
  day: ChapterDayEntry,
  titles: Promise<Titles>,
): Promise<Details> {
  const [plan, checkIn] = await Promise.allSettled([
    getSupportPlanActionOccurrences(day.localDate, day.localDate),
    day.emotionLevel === null
      ? Promise.resolve(null)
      : getEmotionCheckIn(day.localDate),
  ])
  return {
    phase: 'ready',
    activities:
      plan.status === 'fulfilled'
        ? activitiesOf(plan.value.occurrences, day.localDate, await titles)
        : null,
    checkIn: checkIn.status === 'fulfilled' ? checkIn.value : null,
  }
}

export function compareText(days: readonly ChapterDayEntry[], index: number) {
  const level = days[index].emotionLevel
  if (level === null) return 'Ngày này bạn chưa ghi cảm xúc.'
  const previous = days
    .slice(0, index)
    .findLast((item) => item.emotionLevel !== null)
  if (!previous || previous.emotionLevel === null)
    return 'Lần ghi cảm xúc đầu tiên trong giai đoạn này.'
  const when = dayMonth(previous.localDate)
  if (level > previous.emotionLevel)
    return `Nhẹ nhõm hơn lần ghi trước (${when}).`
  if (level < previous.emotionLevel) return `Nặng hơn lần ghi trước (${when}).`
  return `Giữ mức như lần ghi trước (${when}).`
}

const fullDate = (localDate: string) =>
  `${localDate.slice(8, 10)}/${localDate.slice(5, 7)}/${localDate.slice(0, 4)}`

const neighbour = ({ day, dayNumber }: MapStation) =>
  `Ngày ${dayNumber} (${dayMonth(day.localDate)})`

function ActivityIcon({ state }: Readonly<{ state: DayActivity['state'] }>) {
  if (state === 'COMPLETED')
    return <CheckCircle2 size={20} aria-hidden="true" data-state={state} />
  if (state === 'SKIPPED')
    return <CircleSlash size={20} aria-hidden="true" data-state={state} />
  return <Circle size={20} aria-hidden="true" data-state={state} />
}

export function DayDetailDialog({
  stations,
  index,
  onIndexChange,
  onClose,
}: Readonly<{
  stations: readonly MapStation[]
  index: number | null
  onIndexChange: (index: number) => void
  onClose: () => void
}>) {
  const ids = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  // Keeps the last day on screen while the dialog plays its exit.
  const [shown, setShown] = useState(index ?? 0)
  const [step, setStep] = useState<'next' | 'previous'>('next')
  const [tab, setTab] = useState<Tab>('overview')
  const [details, setDetails] = useState<Record<string, Details>>({})
  const cache = useRef(new Map<string, Promise<Details>>())
  const titles = useRef<Promise<Titles>>(undefined)
  const bodyRef = useRef<HTMLDivElement>(null)
  if (index !== null && index !== shown) {
    setStep(index > shown ? 'next' : 'previous')
    setShown(index)
  }

  const total = stations.length
  const station = stations.at(Math.min(shown, total - 1))
  const day = station?.day

  useEffect(() => {
    if (index === null || !day) return
    const key = day.localDate
    let request = cache.current.get(key)
    if (!request) {
      titles.current ??= loadTitles()
      request = loadDetails(day, titles.current)
      cache.current.set(key, request)
    }
    let live = true
    void request.then((value) => {
      if (live) setDetails((current) => ({ ...current, [key]: value }))
    })
    bodyRef.current?.scrollTo?.({ top: 0 })
    return () => {
      live = false
    }
  }, [index, day])

  if (!station || !day) return null
  const mood = day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
  const tone = mood ? moodTone[mood.key] : NO_MOOD
  const talks = day.talks ?? []
  const journalEntries = day.journalEntries ?? null
  const loaded = details[day.localDate] ?? { phase: 'loading' as const }
  const activities =
    loaded.phase === 'ready' ? loaded.activities : ([] as DayActivity[])
  const checkIn = loaded.phase === 'ready' ? loaded.checkIn : null
  const done = activities?.filter((item) => item.state === 'COMPLETED').length
  const doneCount =
    loaded.phase === 'ready' && activities ? done : day.supportCompleted
  const timeline = timelineOf({
    checkIn,
    activities: activities ?? [],
    talks,
    journalEntries,
    moodText: mood ? `${mood.label} (${day.emotionLevel}/5)` : null,
  })
  const go = (next: number) => {
    if (next >= 0 && next < total) onIndexChange(next)
  }
  const tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'overview', label: 'Tổng quan' },
    {
      key: 'timeline',
      label: `Dòng thời gian${loaded.phase === 'ready' ? ` (${timeline.length})` : ''}`,
    },
  ]

  return (
    <Dialog
      open={index !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      labelledBy={`${ids}-title`}
      describedBy={`${ids}-lead`}
      className={styles.dayDialog}
    >
      <div
        className={styles.dayShell}
        style={
          {
            '--day-color': tone.color,
            '--day-soft': tone.soft,
          } as CSSProperties
        }
        onKeyDown={(event) => {
          const step =
            event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
          if (!step || event.altKey || event.ctrlKey || event.metaKey) return
          // Tabs and links keep their own arrow-key meaning.
          if ((event.target as HTMLElement).closest('[role="tab"], a')) return
          event.preventDefault()
          go(shown + step)
        }}
      >
        <header className={styles.dayHeader}>
          <div className={styles.dayBadge} aria-hidden="true">
            <i key={shown} data-step={step}>
              {station.dayNumber}
            </i>
          </div>
          <div className={styles.dayHeading}>
            <div className={styles.dayMeta}>
              Chặng {station.chapterNumber} · {weekdayOf(day.localDate)} ·{' '}
              {fullDate(day.localDate)}
            </div>
            <h2 id={`${ids}-title`} className={styles.dayTitle}>
              Ngày {station.dayNumber} ({dayMonth(day.localDate)})
            </h2>
            <div id={`${ids}-lead`} className={styles.dayLead}>
              {compareText(
                stations.map((item) => item.day),
                shown,
              )}
            </div>
          </div>
          <button
            type="button"
            className={styles.dayClose}
            onClick={onClose}
            aria-label="Đóng chi tiết ngày"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <dl className={styles.dayStrip}>
          <div>
            <dt>Cảm xúc ghi nhận</dt>
            <dd className={styles.dayStripMood}>
              {mood ? (
                <>
                  {mood.label} <b>{day.emotionLevel}/5</b>
                </>
              ) : (
                'Chưa ghi'
              )}
            </dd>
            {mood && (
              <div className={styles.dayScale} aria-hidden="true">
                {[1, 2, 3, 4, 5].map((level) => (
                  <i
                    key={level}
                    data-on={level <= (day.emotionLevel ?? 0) || undefined}
                  />
                ))}
              </div>
            )}
          </div>
          <div>
            <dt>Hoạt động hỗ trợ</dt>
            <dd>
              {doneCount === null || doneCount === undefined
                ? '–'
                : `${doneCount} đã làm`}
            </dd>
          </div>
          <div>
            <dt>Trò chuyện cùng Mầm</dt>
            <dd>
              {!day.talks
                ? '–'
                : talks.length > 0
                  ? `${talks.length} cuộc trò chuyện`
                  : 'Không có'}
            </dd>
          </div>
          <div>
            <dt>Nhật ký</dt>
            <dd>
              {journalEntries === null
                ? '–'
                : journalEntries > 0
                  ? `Đã viết ${journalEntries} bài`
                  : 'Chưa viết'}
            </dd>
          </div>
        </dl>

        <div
          className={styles.dayTabs}
          role="tablist"
          aria-label="Cách xem ngày này"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            const next = tab === 'overview' ? 'timeline' : 'overview'
            setTab(next)
            document.getElementById(`${ids}-tab-${next}`)?.focus()
          }}
        >
          {tabs.map((item) => (
            <button
              key={item.key}
              id={`${ids}-tab-${item.key}`}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              aria-controls={`${ids}-panel`}
              tabIndex={tab === item.key ? 0 : -1}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          ref={bodyRef}
          id={`${ids}-panel`}
          role="tabpanel"
          aria-labelledby={`${ids}-tab-${tab}`}
          aria-busy={loaded.phase === 'loading'}
          className={styles.dayBody}
          tabIndex={0}
        >
          <div key={`${shown}-${tab}`} className={styles.dayPane}>
            {tab === 'overview' ? (
              <div className={styles.dayColumns}>
                <div className={styles.dayColumn}>
                  <section aria-labelledby={`${ids}-activities`}>
                    <div className={styles.daySectionHead}>
                      <h3 id={`${ids}-activities`}>
                        <Activity size={16} aria-hidden="true" />
                        Hoạt động đã làm trong ngày
                      </h3>
                      {loaded.phase === 'ready' &&
                        activities &&
                        activities.length > 0 && (
                          <div className={styles.dayCount}>
                            {done}/{activities.length} đã làm
                          </div>
                        )}
                    </div>
                    {loaded.phase === 'loading' ? (
                      <div className={styles.daySkeleton}>
                        <Skeleton height={18} width="72%" />
                        <Skeleton height={14} width="48%" />
                        <Skeleton height={18} width="64%" />
                      </div>
                    ) : activities === null ? (
                      <div className={styles.dayEmpty}>
                        {(day.supportCompleted ?? 0) > 0
                          ? `Bạn đã làm ${day.supportCompleted} hoạt động trong kế hoạch vào ngày này.`
                          : day.supportCompleted === 0
                            ? 'Chưa có hoạt động nào được đánh dấu xong vào ngày này.'
                            : 'Chưa xem được hoạt động của ngày này.'}
                      </div>
                    ) : activities.length === 0 ? (
                      <div className={styles.dayEmpty}>
                        {(day.supportCompleted ?? 0) > 0
                          ? `Bạn đã làm ${day.supportCompleted} hoạt động trong kế hoạch vào ngày này.`
                          : day.supportCompleted === 0
                            ? 'Chưa có hoạt động nào được đánh dấu xong vào ngày này.'
                            : 'Ngày này không có hoạt động nào trong kế hoạch.'}
                      </div>
                    ) : (
                      <ul className={styles.dayActivities}>
                        {activities.map((activity) => (
                          <li key={activity.id} data-state={activity.state}>
                            <ActivityIcon state={activity.state} />
                            <div>
                              <div className={styles.dayActivityMeta}>
                                <time dateTime={activity.time}>
                                  {activity.time}
                                </time>
                                <span aria-hidden="true">·</span>
                                <b>{activityStateLabel[activity.state]}</b>
                              </div>
                              <div className={styles.dayActivityTitle}>
                                {activity.title}
                              </div>
                              {activity.helpfulness && (
                                <div className={styles.dayActivityNote}>
                                  Cảm nhận sau khi làm:{' '}
                                  {helpfulnessCopy[activity.helpfulness]}
                                </div>
                              )}
                              {activity.reflection && (
                                <blockquote
                                  className={styles.dayActivityReflection}
                                >
                                  {activity.reflection}
                                </blockquote>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {checkIn && (checkIn.factors.length > 0 || checkIn.note) && (
                    <section
                      className={styles.daySubsection}
                      aria-labelledby={`${ids}-checkin`}
                    >
                      <h4 id={`${ids}-checkin`}>
                        <HeartPulse size={16} aria-hidden="true" />
                        Bối cảnh khi ghi cảm xúc
                        <time dateTime={checkIn.recordedAt}>
                          {clockOf(checkIn.recordedAt)}
                        </time>
                      </h4>
                      {checkIn.factors.length > 0 && (
                        <div className={styles.dayFactors}>
                          {factorsOf(checkIn).map((factor) => (
                            <div key={factor}>{factor}</div>
                          ))}
                        </div>
                      )}
                      {checkIn.note && (
                        <blockquote className={styles.dayNote}>
                          {checkIn.note}
                        </blockquote>
                      )}
                    </section>
                  )}
                </div>

                <div className={`${styles.dayColumn} ${styles.dayAside}`}>
                  <section aria-labelledby={`${ids}-talks`}>
                    <div className={styles.daySectionHead}>
                      <h3 id={`${ids}-talks`}>
                        <MessageCircle size={16} aria-hidden="true" />
                        Trò chuyện cùng Mầm
                      </h3>
                    </div>
                    {talks.length > 0 ? (
                      <ul className={styles.dayTalks}>
                        {talks.map((talk) => (
                          <li key={talk.id}>
                            {talk.title ?? 'Một cuộc trò chuyện'}
                          </li>
                        ))}
                      </ul>
                    ) : day.talks === undefined ? (
                      <Skeleton height={18} width="70%" />
                    ) : (
                      <div className={styles.dayEmpty}>
                        {day.talks === null
                          ? 'Chưa xem được các cuộc trò chuyện của ngày này.'
                          : 'Ngày này bạn không trò chuyện cùng Mầm.'}
                      </div>
                    )}
                    <Link href="/ai-companion" className={styles.dayLink}>
                      Mở trò chuyện cùng Mầm
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </section>

                  <section
                    className={styles.daySubsection}
                    aria-labelledby={`${ids}-journal`}
                  >
                    <div className={styles.daySectionHead}>
                      <h3 id={`${ids}-journal`}>
                        <BookOpen size={16} aria-hidden="true" />
                        Nhật ký trong ngày
                      </h3>
                    </div>
                    {day.journalEntries === undefined ? (
                      <Skeleton height={18} width="60%" />
                    ) : (
                      <div className={styles.dayEmpty}>
                        {journalEntries === null
                          ? 'Chưa xem được nhật ký của ngày này.'
                          : journalEntries > 0
                            ? `Bạn đã viết ${journalEntries} bài nhật ký vào ngày này.`
                            : 'Bạn chưa viết nhật ký vào ngày này.'}
                      </div>
                    )}
                    {(journalEntries ?? 0) > 0 && (
                      <Link href="/journal" className={styles.dayLink}>
                        Đọc lại nhật ký
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </section>
                </div>
              </div>
            ) : loaded.phase === 'loading' ? (
              <div className={styles.daySkeleton}>
                <Skeleton height={18} width="60%" />
                <Skeleton height={18} width="70%" />
                <Skeleton height={18} width="50%" />
              </div>
            ) : timeline.length === 0 ? (
              <div className={styles.dayEmpty}>
                Ngày này chưa có ghi nhận nào.
              </div>
            ) : (
              <section aria-labelledby={`${ids}-timeline`}>
                <div className={styles.daySectionHead}>
                  <h3 id={`${ids}-timeline`}>
                    <Clock size={16} aria-hidden="true" />
                    Diễn biến trong ngày {station.dayNumber}
                  </h3>
                </div>
                <ol className={styles.dayTimeline}>
                  {timeline.map((item) => (
                    <li key={item.key} data-kind={item.kind}>
                      <time dateTime={item.time ?? undefined}>
                        {item.time ?? 'Trong ngày'}
                      </time>
                      <div>
                        <div className={styles.dayTimelineKind}>
                          {item.kind === 'mood'
                            ? 'Ghi nhận cảm xúc'
                            : item.kind === 'activity'
                              ? 'Hoạt động hỗ trợ'
                              : item.kind === 'talk'
                                ? 'Cùng Mầm'
                                : 'Nhật ký'}
                          {item.detail && (
                            <>
                              {' '}
                              · <span>{item.detail}</span>
                            </>
                          )}
                        </div>
                        <div className={styles.dayTimelineTitle}>
                          {item.title}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>

        <footer className={styles.dayFooter}>
          <button
            type="button"
            aria-disabled={shown === 0}
            onClick={() => go(shown - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {shown > 0 ? neighbour(stations[shown - 1]) : 'Đầu hành trình'}
          </button>
          <div className={styles.dayPosition} aria-live="polite">
            {shown + 1}/{total}
          </div>
          <button
            type="button"
            aria-disabled={shown >= total - 1}
            onClick={() => go(shown + 1)}
          >
            {shown < total - 1
              ? neighbour(stations[shown + 1])
              : 'Cuối hành trình'}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
