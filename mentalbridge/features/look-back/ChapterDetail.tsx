import {
  Activity,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  ListChecks,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties } from 'react'

import { Skeleton } from '@/components/ui/Skeleton'
import type {
  Instrument,
  ScreeningLevel,
} from '@/features/assessment/api/care-contract'
import { PlanChapterOutcome } from '@/features/chapter-report/PlanChapterOutcome'
import { levelLabels } from '@/features/assessment/components/assessment-meanings'
import { emotionPresentation } from '@/lib/emotion-check-in/presentation'

import styles from './ChapterDetail.module.css'
import type { ChapterScreening, LookBackChapter } from './look-back-chapters'
import {
  dateRange,
  dayMonth,
  dimensionLabel,
  helpfulnessLabel,
  moodLabel,
  moodTone,
} from './look-back-copy'
import { isModerateOrAbove } from './look-back-model'

const count = (value: number | null) => value ?? '–'
const band = (level: ScreeningLevel) =>
  `Mức ${levelLabels[level].toLowerCase()}`
const LEGEND = ['GREAT', 'GOOD', 'OKAY', 'LOW', 'VERY_LOW'] as const
const DAYS = 14
const TAG: Record<Instrument, string> = { PHQ9: 'PHQ-9', GAD7: 'GAD-7' }

/** The levels of one instrument, mildest first. GAD-7 has no "khá nặng" band: its top band (15–21) is "nặng". */
const levelsOf = (instrument: Instrument) =>
  (Object.keys(levelLabels) as ScreeningLevel[]).filter(
    (level) => instrument === 'PHQ9' || level !== 'MODERATELY_SEVERE',
  )

const statusOf = ({ previous, current }: ChapterScreening) =>
  !previous
    ? `${band(current.level)} · chưa có kết quả trước`
    : previous.level === current.level
      ? `${band(current.level)} · giữ nguyên`
      : `${band(previous.level)} → ${band(current.level)}`

function Band({ item }: Readonly<{ item: ChapterScreening }>) {
  const levels = levelsOf(item.instrument)
  // A level the instrument does not have reads as its top band rather than as no band.
  const found = levels.indexOf(item.current.level)
  const at = found < 0 ? levels.length - 1 : found
  return (
    <li
      className={styles.assess}
      data-level={item.current.level.toLowerCase()}
      style={{ '--n': levels.length } as CSSProperties}
    >
      <div className={styles.assessTop}>
        <div className={styles.assessName}>
          {dimensionLabel[item.instrument].plain}
          <div className={styles.assessTag}>{TAG[item.instrument]}</div>
        </div>
        <div className={styles.assessStatus}>{statusOf(item)}</div>
      </div>
      <div className={styles.segments} aria-hidden="true">
        {levels.map((level, index) => (
          <i
            key={level}
            className={styles.segment}
            data-on={index <= at ? 'true' : undefined}
          />
        ))}
      </div>
      <div className={styles.segmentNames} aria-hidden="true">
        {levels.map((level, index) => (
          <div key={level} data-now={index === at ? 'true' : undefined}>
            {levelLabels[level]}
          </div>
        ))}
      </div>
    </li>
  )
}

function Tile({
  label,
  value,
  previous,
  unit,
  icon: Icon,
  index,
  planHref,
  ofChapter = true,
}: Readonly<{
  label: string
  value: number | null
  previous: number | null
  unit: string
  icon: LucideIcon
  index: number
  /** Where an empty count points; only the plan count has somewhere to go. */
  planHref?: string
  /** A count of days or daily tasks, so it reads against the 14 days; journal posts are not. */
  ofChapter?: boolean
}>) {
  const share = Math.min(100, Math.round(((value ?? 0) / DAYS) * 100))
  const change = value !== null && previous !== null ? value - previous : null
  return (
    <div
      className={`${styles.tile} ${styles.rise}${value === null ? ` ${styles.tileEmpty}` : ''}`}
      style={{ '--rr-i': index } as CSSProperties}
    >
      <div className={styles.tileTop}>
        <dt className={styles.tileLabel}>{label}</dt>
        <div className={styles.iconTile} aria-hidden="true">
          <Icon size={16} />
        </div>
      </div>
      {value === null ? (
        <>
          <dd className={styles.tileNone}>Chưa có số liệu</dd>
          {planHref && (
            <dd>
              <Link className={styles.tileLink} href={planHref}>
                Mở kế hoạch hỗ trợ →
              </Link>
            </dd>
          )}
        </>
      ) : (
        <>
          <dd className={styles.tileValueRow}>
            <div className={styles.tileNumber}>{value}</div>
            {change !== null && change !== 0 && (
              <div className={styles.pill}>
                {change > 0 ? '+' : '\u2212'}
                {Math.abs(change)} {unit}
              </div>
            )}
          </dd>
          {ofChapter && (
            <dd className={styles.tileBar} aria-hidden="true">
              <div
                className={`${styles.fill} ${styles.fillWeek2}`}
                style={{ width: `${share}%` }}
              />
            </dd>
          )}
          <dd className={styles.caption}>
            14 ngày trước đó: {count(previous)}
            {ofChapter ? ` · ${share}% chặng` : ''}
          </dd>
        </>
      )}
    </div>
  )
}

function Mood({ chapter }: Readonly<{ chapter: LookBackChapter }>) {
  const { days } = chapter
  const heading = `mood-${chapter.number}`
  return (
    <section
      className={`${styles.surface} ${styles.rise}`}
      style={{ '--rr-i': 5 } as CSSProperties}
      aria-labelledby={heading}
    >
      <div className={styles.surfaceHead}>
        <div className={styles.titleGroup}>
          <div className={styles.iconTile} aria-hidden="true">
            <CalendarDays size={17} />
          </div>
          <h3 id={heading} className={styles.surfaceTitle}>
            Cảm xúc hằng ngày
          </h3>
        </div>
        {days !== null && (
          <div className={styles.surfaceMeta}>
            {chapter.goodDays} ngày tốt hoặc rất tốt · {chapter.checkInDays}{' '}
            ngày ghi
          </div>
        )}
      </div>
      {days === null ? (
        <div className={styles.note}>
          Chỉ giữ chi tiết theo ngày trong 90 ngày gần nhất.
        </div>
      ) : (
        <>
          <div
            className={styles.dots}
            role="img"
            aria-label={`${chapter.checkInDays} ngày có ghi cảm xúc, ${chapter.goodDays} ngày tốt hoặc rất tốt`}
          >
            {days.map((day, index) => {
              const mood =
                day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
              return (
                <i
                  key={day.localDate}
                  className={styles.dot}
                  data-empty={mood ? undefined : 'true'}
                  title={`${dayMonth(day.localDate)}: ${mood?.label ?? 'chưa ghi'}`}
                  style={
                    {
                      '--d': index,
                      ...(mood ? { background: moodTone[mood.key].color } : {}),
                    } as CSSProperties
                  }
                />
              )
            })}
          </div>
          <ul className={styles.legend} aria-label="Ý nghĩa màu của các chấm">
            {LEGEND.map((key) => (
              <li key={key}>
                <i
                  className={styles.legendDot}
                  style={{ background: moodTone[key].color }}
                />
                {emotionPresentation[key].label}
              </li>
            ))}
            <li>
              <i className={styles.legendDot} data-empty="true" />
              Chưa ghi
            </li>
          </ul>
        </>
      )}
    </section>
  )
}

function Done({
  chapter,
  titles,
}: Readonly<{
  chapter: LookBackChapter
  titles: ReadonlyMap<string, string>
}>) {
  const { support, reflections } = chapter
  if (support.completed === null) return null
  const none = support.completed + (support.skipped ?? 0) === 0
  const heading = `done-${chapter.number}`
  return (
    <section
      className={`${styles.surface} ${styles.rise}`}
      style={{ '--rr-i': 6 } as CSSProperties}
      aria-labelledby={heading}
    >
      <div className={styles.titleGroup}>
        <div className={styles.iconTile} aria-hidden="true">
          <ListChecks size={17} />
        </div>
        <h3 id={heading} className={styles.surfaceTitle}>
          Việc đã làm
        </h3>
      </div>
      {none ? (
        <div className={styles.note}>
          Chặng này chưa có hoạt động nào được ghi.
        </div>
      ) : (
        <div className={styles.lead}>
          {support.completed} việc hoàn thành · {count(support.skipped)} bỏ qua
        </div>
      )}
      {reflections.length > 0 && (
        <ul className={styles.reflections}>
          {reflections.map((item) => (
            <li key={item.occurrenceId} className={styles.reflection}>
              <div className={styles.reflectionTitle}>
                {(item.resourceId && titles.get(item.resourceId)) ||
                  (item.localDate
                    ? `Hoạt động ngày ${dayMonth(item.localDate)}`
                    : 'Một hoạt động trong kế hoạch')}
              </div>
              <div className={styles.reflectionKind}>
                {helpfulnessLabel[item.helpfulness]}
              </div>
              {item.reflection && (
                <blockquote className={styles.quote}>
                  “{item.reflection}”
                </blockquote>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** One closed chapter: own records and screening bands side by side, three counts against the 14 days before it, daily mood and what was done. */
export function ChapterDetail({
  chapter,
  titles,
  pointer = false,
  withPlan = true,
}: Readonly<{
  chapter: LookBackChapter
  titles: ReadonlyMap<string, string>
  /** Offer the specialist link when a band is moderate or higher. */
  pointer?: boolean
  /** No plan ran in these days: the plan count has nothing to say. */
  withPlan?: boolean
}>) {
  const showPointer =
    pointer && chapter.screening.some((s) => isModerateOrAbove(s.current.level))
  return (
    <div className={styles.chapter}>
      <div className={styles.top}>
        <PlanChapterOutcome chapter={chapter} />
        {chapter.screening.length > 0 && (
          // Clinical result: it reads still, with no entrance.
          <section
            className={styles.surface}
            aria-labelledby={`screen-${chapter.number}`}
            data-page-motion="off"
          >
            <div className={styles.surfaceHead}>
              <div className={styles.titleGroup}>
                <div className={styles.iconTile} aria-hidden="true">
                  <ClipboardCheck size={17} />
                </div>
                <h3
                  id={`screen-${chapter.number}`}
                  className={styles.surfaceTitle}
                >
                  Kết quả tự đánh giá
                </h3>
              </div>
              <div className={styles.surfaceMeta}>So với lần trước</div>
            </div>
            <ul className={styles.assessList}>
              {chapter.screening.map((item) => (
                <Band key={item.instrument} item={item} />
              ))}
            </ul>
            <details className={styles.more}>
              <summary>
                Xem điểm chi tiết
                <ChevronDown aria-hidden="true" size={15} />
              </summary>
              <ul className={styles.details}>
                {chapter.screening.map((item) => (
                  <li key={item.instrument}>
                    {dimensionLabel[item.instrument].name}:{' '}
                    {item.previous ? `${item.previous.score} → ` : ''}
                    {item.current.score} điểm
                  </li>
                ))}
              </ul>
            </details>
            {showPointer && (
              <div className={styles.pointer}>
                <div>
                  Muốn được giải thích rõ hơn về kết quả? Bạn có thể trao đổi
                  với chuyên gia.
                </div>
                <Link className={styles.quiet} href="/specialists">
                  Tìm chuyên gia
                </Link>
              </div>
            )}
          </section>
        )}
      </div>
      <dl className={styles.tiles}>
        <Tile
          label="Bài nhật ký"
          value={chapter.journal.current}
          previous={chapter.journal.previous}
          unit="bài"
          icon={BookOpen}
          ofChapter={false}
          index={2}
        />
        <Tile
          label="Ngày ghi cảm xúc"
          value={chapter.checkInDays}
          previous={chapter.previousCheckInDays}
          unit="ngày"
          icon={Activity}
          index={3}
        />
        {withPlan && (
          <Tile
            label="Việc hoàn thành"
            value={chapter.support.completed}
            previous={chapter.support.previousCompleted}
            unit="việc"
            icon={ListChecks}
            index={4}
            planHref="/support-plan"
          />
        )}
      </dl>
      <Mood chapter={chapter} />
      <Done chapter={chapter} titles={titles} />
    </div>
  )
}

/** Same shapes as the detail, so the result lands without moving the page. */
export function ChapterDetailSkeleton() {
  return (
    <div className={styles.chapter} aria-hidden="true">
      <div className={styles.skeletonTop}>
        <Skeleton width="100%" height="410px" />
        <Skeleton width="100%" height="410px" />
      </div>
      <div className={styles.tiles}>
        <Skeleton width="100%" height="162px" />
        <Skeleton width="100%" height="162px" />
        <Skeleton width="100%" height="162px" />
      </div>
      <Skeleton width="100%" height="168px" />
      <Skeleton width="100%" height="112px" />
    </div>
  )
}

export const chapterRange = (chapter: LookBackChapter) =>
  dateRange(chapter.startLocalDate, chapter.endLocalDate)
