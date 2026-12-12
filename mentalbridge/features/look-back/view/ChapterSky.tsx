import Link from 'next/link'
import { useMemo, useState, type CSSProperties } from 'react'
import { Sparkles, Wind } from 'lucide-react'
import { ChapterConstellationMap } from './ChapterConstellationMap'
import type { SkyViewMode } from './constellationLogic'
import {
  formatPaddedDate,
  getEmotionAriaLabel,
  isSparseChapter,
} from './lookBackLogic'
import { EMOTION_LABELS, type ChapterDayEntry } from './look-back-view-model'
import { getWeatherToneClass, WeatherGlyph } from './WeatherGlyph'
import styles from './ChapterSky.module.css'

interface ChapterSkyProps {
  title?: string
  days: ChapterDayEntry[]
  weekMood?: { first: string; second: string }
  isRunning?: boolean
  currentDay?: number
  lengthDays?: number
  supportCompleted?: number
  checkInHref?: string
}

export function ChapterSky({
  title = 'Bầu trời 14 ngày',
  days,
  weekMood,
  isRunning = false,
  currentDay = 0,
  lengthDays = 14,
  supportCompleted = 0,
  checkInHref,
}: ChapterSkyProps) {
  const [viewMode, setViewMode] = useState<SkyViewMode>('bands')

  const defaultSelectedDate = useMemo(() => {
    const rev = [...days].reverse().find((d) => d.emotionLevel !== null)
    return rev?.localDate ?? days[0]?.localDate ?? null
  }, [days])

  const [selectedDate, setSelectedDate] = useState<string | null>(
    defaultSelectedDate,
  )
  const [hoveredDate, setHoveredDate] = useState<string | null>(null)

  // Another chặng: start again from its last recorded day.
  const [shownDefault, setShownDefault] = useState(defaultSelectedDate)
  if (shownDefault !== defaultSelectedDate) {
    setShownDefault(defaultSelectedDate)
    setSelectedDate(defaultSelectedDate)
  }

  if (!isRunning && isSparseChapter(days)) {
    return (
      <section aria-labelledby="sky-heading" className={styles.card}>
        <div className={styles.header}>
          <h2 id="sky-heading" className={styles.title}>
            {title}
          </h2>
        </div>
        <div className={styles.sparseBox}>
          <p className={styles.sparseText}>Chặng này có ít ngày ghi cảm xúc</p>
          {checkInHref && (
            <Link href={checkInHref} className={styles.checkInButton}>
              Ghi cảm xúc hôm nay
            </Link>
          )}
        </div>
      </section>
    )
  }

  const totalSlots = isRunning ? lengthDays : 14
  const slots: Array<
    | { kind: 'past'; day: ChapterDayEntry; slotIdx: number }
    | { kind: 'future'; index: number }
  > = []

  for (let i = 0; i < totalSlots; i += 1) {
    if (isRunning && i >= currentDay) {
      slots.push({ kind: 'future', index: i })
    } else if (days[i]) {
      slots.push({ kind: 'past', day: days[i], slotIdx: i })
    } else {
      slots.push({ kind: 'future', index: i })
    }
  }

  const weekOne = slots.slice(0, 7)
  const weekTwo = slots.slice(7, 14)
  const activeDate = hoveredDate ?? selectedDate
  const activeEntry = activeDate
    ? (days.find((d) => d.localDate === activeDate) ?? null)
    : null

  const renderWeekBand = (
    weekLabel: string,
    rowSlots: typeof slots,
    moodText: string | undefined,
    offset: number,
    isWarmWeek: boolean,
  ) => (
    <div
      key={weekLabel}
      className={`${styles.weekBand} ${isWarmWeek ? styles.weekBandWarm : styles.weekBandCool}`}
    >
      <div className={styles.weekHeaderCol}>
        <span className={styles.weekLabel}>{weekLabel}</span>
        {moodText && (
          <p className={styles.weekMoodLabel}>thường ở mức {moodText}</p>
        )}
      </div>

      <div className={styles.skyTrack}>
        {/* Animated flowing atmospheric breeze curve behind weather tokens */}
        <svg
          viewBox="0 0 420 52"
          preserveAspectRatio="none"
          className={styles.windStreamSvg}
          aria-hidden="true"
        >
          <path
            d={
              isWarmWeek
                ? 'M 14 28 C 80 12, 145 40, 210 24 C 275 10, 340 36, 406 20'
                : 'M 14 22 C 85 38, 150 12, 215 28 C 280 42, 345 16, 406 26'
            }
            fill="none"
            stroke={
              isWarmWeek
                ? 'rgba(130, 166, 140, 0.42)'
                : 'rgba(122, 156, 173, 0.42)'
            }
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />
        </svg>

        {rowSlots.map((slot, i) => {
          const delayMs = Math.min((offset + i) * 32, 420)
          if (slot.kind === 'future') {
            return (
              <div key={`future-${slot.index}`} className={styles.dayCell}>
                <div
                  className={styles.futureSlot}
                  aria-label={`Ngày ${slot.index + 1}: chưa tới`}
                  title={`Ngày ${slot.index + 1}`}
                >
                  <span className={styles.futureDayNum}>N{slot.index + 1}</span>
                </div>
              </div>
            )
          }

          const ariaLabel = getEmotionAriaLabel(
            slot.day.localDate,
            slot.day.emotionLevel,
          )
          const toneKey = getWeatherToneClass(
            slot.day.emotionLevel,
          ) as keyof typeof styles
          const isCurrentRunningDay =
            isRunning && slot.slotIdx === currentDay - 1
          const isActive = activeDate === slot.day.localDate

          return (
            <div key={slot.day.localDate} className={styles.dayCell}>
              <button
                type="button"
                aria-label={ariaLabel}
                aria-pressed={selectedDate === slot.day.localDate}
                onMouseEnter={() => setHoveredDate(slot.day.localDate)}
                onMouseLeave={() =>
                  setHoveredDate((cur) =>
                    cur === slot.day.localDate ? null : cur,
                  )
                }
                onClick={() => setSelectedDate(slot.day.localDate)}
                onFocus={() => setSelectedDate(slot.day.localDate)}
                className={`${styles.dayButton} ${styles[toneKey]} ${
                  isActive ? styles.dayButtonActive : ''
                } ${isCurrentRunningDay ? styles.dayButtonToday : ''}`}
                style={{ '--reveal-delay': `${delayMs}ms` } as CSSProperties}
              >
                {slot.day.emotionLevel !== null ? (
                  <WeatherGlyph level={slot.day.emotionLevel} size={18} />
                ) : (
                  <span className={styles.emptyDot} aria-hidden="true" />
                )}
              </button>
              <span className={styles.dayMiniDate} aria-hidden="true">
                {formatPaddedDate(slot.day.localDate).slice(0, 5)}
              </span>
              <span aria-hidden="true" className={styles.tooltip}>
                {ariaLabel}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )

  return (
    <section aria-labelledby="sky-heading" className={styles.card}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 id="sky-heading" className={styles.title}>
            {title}
          </h2>
          {isRunning ? (
            <p className={styles.meta}>
              Ngày {currentDay}/{lengthDays}
            </p>
          ) : (
            activeEntry && (
              <p className={styles.meta} aria-live="polite">
                {formatPaddedDate(activeEntry.localDate)} ·{' '}
                {activeEntry.emotionLevel !== null
                  ? EMOTION_LABELS[activeEntry.emotionLevel]
                  : 'không ghi'}
              </p>
            )
          )}
        </div>

        <div
          role="group"
          aria-label="Chế độ hiển thị bầu trời 14 ngày"
          className={styles.viewModeSwitch}
        >
          <span
            aria-hidden="true"
            className={`${styles.switchThumb} ${
              viewMode === 'constellation' ? styles.switchThumbRight : ''
            }`}
          />
          <button
            type="button"
            aria-pressed={viewMode === 'bands'}
            onClick={() => setViewMode('bands')}
            className={`${styles.modeButton} ${
              viewMode === 'bands' ? styles.modeButtonActive : ''
            }`}
          >
            <Wind size={14} aria-hidden="true" />
            <span>Dải 2 tuần</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'constellation'}
            onClick={() => setViewMode('constellation')}
            className={`${styles.modeButton} ${
              viewMode === 'constellation' ? styles.modeButtonActive : ''
            }`}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Bản đồ chòm sao</span>
          </button>
        </div>
      </div>

      <div key={viewMode} className={styles.modeStage}>
        {viewMode === 'constellation' ? (
          <ChapterConstellationMap
            days={days}
            weekMood={weekMood}
            isRunning={isRunning}
            currentDay={currentDay}
            lengthDays={lengthDays}
          />
        ) : (
          <div className={styles.weeksStack}>
            {renderWeekBand('Tuần 1', weekOne, weekMood?.first, 0, false)}
            {renderWeekBand('Tuần 2', weekTwo, weekMood?.second, 7, true)}
          </div>
        )}
      </div>

      {isRunning && (
        <div className={styles.runningStats}>
          <span>
            Ngày {currentDay}/{lengthDays} đang diễn ra
          </span>
          <span aria-hidden="true">·</span>
          <span>Đã làm {supportCompleted} việc trong kế hoạch</span>
        </div>
      )}
    </section>
  )
}
