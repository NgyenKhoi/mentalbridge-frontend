'use client'

import { Check, Plus } from 'lucide-react'
import {
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import { emotionPresentation } from '@/lib/emotion-check-in/presentation'

import { dayMonth, moodLabel, moodTone, weekdayOf } from '../look-back-copy'
import { compareText, DayDetailDialog } from './DayDetailDialog'
import {
  LEVEL_LINES,
  STAGE_HEIGHT,
  layoutJourneyMap,
  roadPath,
  type MapSection,
  type MapStation,
} from './journey-map-layout'
import styles from './JourneyMap.module.css'

const NO_MOOD = '#9AA6A0'
const LEGEND = ['GREAT', 'GOOD', 'OKAY', 'LOW', 'VERY_LOW'] as const
const CARD_WIDTH = 288

const toneOf = (level: number | null) =>
  level === null ? null : moodTone[moodLabel(level).key]

type Preview = Readonly<{
  index: number
  left: number
  top: number
  place: 'above' | 'below'
}>

/** The quick look beside a station. The dialog holds the same facts, so this one is for the eye only. */
function DayCard({
  stations,
  preview,
}: Readonly<{ stations: readonly MapStation[]; preview: Preview }>) {
  const { day, dayNumber } = stations[preview.index]
  const mood = day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
  const tone = toneOf(day.emotionLevel)
  return (
    <div
      className={styles.dayPreview}
      data-place={preview.place}
      style={{ left: preview.left, top: preview.top }}
      aria-hidden="true"
    >
      <div className={styles.previewHead}>
        <div>
          <div className={styles.previewDate}>
            Ngày {dayNumber} ({dayMonth(day.localDate)})
          </div>
          <div className={styles.previewWeekday}>
            {weekdayOf(day.localDate)}
          </div>
        </div>
        <div
          className={styles.previewMood}
          style={
            tone ? { background: tone.soft, color: tone.color } : undefined
          }
        >
          {mood ? `${mood.label} ${day.emotionLevel}/5` : 'Chưa ghi'}
        </div>
      </div>
      <div className={styles.previewNote}>
        {compareText(
          stations.map((station) => station.day),
          preview.index,
        )}
      </div>
      {(typeof day.supportCompleted === 'number' ||
        typeof day.journalEntries === 'number') && (
        <div className={styles.previewFacts}>
          {typeof day.supportCompleted === 'number' && (
            <div>
              <Plus size={14} /> {day.supportCompleted} hoạt động đã làm
            </div>
          )}
          {typeof day.journalEntries === 'number' && (
            <div>
              {day.journalEntries > 0 ? (
                <>
                  <Check size={14} /> Đã viết nhật ký
                </>
              ) : (
                'Chưa viết nhật ký'
              )}
            </div>
          )}
        </div>
      )}
      <div className={styles.previewHint}>Bấm để xem chi tiết ngày này</div>
    </div>
  )
}

type JourneyMapProps = Readonly<{
  title: string
  meta?: ReactNode
  sections: readonly MapSection[]
  /** Buttons that bring one section into view; for a map longer than the screen. */
  jump?: boolean
  onOpenDay?: (chapterNumber: number) => void
  children?: ReactNode
}>

/** The emotional road as one flat star map: height is the recorded mood, every station opens its day. */
export function JourneyMap({
  title,
  meta,
  sections,
  jump = false,
  onOpenDay,
  children,
}: JourneyMapProps) {
  const ids = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const wrapRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [detail, setDetail] = useState<number | null>(null)
  const [visited, setVisited] = useState<number | null>(null)

  const { width, zones, stations, future } = useMemo(
    () => layoutJourneyMap(sections),
    [sections],
  )
  const path = useMemo(() => roadPath(stations), [stations])
  const hasMissing = stations.some(({ day }) => day.emotionLevel === null)
  const percentX = (x: number) => `${(x / width) * 100}%`
  const percentY = (y: number) => `${(y / STAGE_HEIGHT) * 100}%`

  const show = (index: number, station: HTMLElement) => {
    const wrap = wrapRef.current?.getBoundingClientRect()
    if (!wrap) return
    const box = station.getBoundingClientRect()
    const half = CARD_WIDTH / 2
    const above = stations[index].y > STAGE_HEIGHT / 2
    setPreview({
      index,
      left: Math.min(
        Math.max(box.left + box.width / 2 - wrap.left, half),
        Math.max(half, wrap.width - half),
      ),
      top: (above ? box.top - 10 : box.bottom + 28) - wrap.top,
      place: above ? 'above' : 'below',
    })
  }
  const openDay = (index: number) => {
    setPreview(null)
    setVisited(index)
    setDetail(index)
    onOpenDay?.(stations[index].chapterNumber)
  }
  const jumpTo = (index: number) => {
    const scroll = scrollRef.current
    if (!scroll) return
    scroll.scrollTo({
      left: (zones[index].x / width) * scroll.scrollWidth - 12,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    })
  }

  return (
    <section
      className={styles.mapSurface}
      aria-labelledby={`${ids}-title`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setPreview(null)
      }}
    >
      <div className={styles.mapHead}>
        <div>
          <h2 id={`${ids}-title`} className={styles.mapTitle}>
            {title}
          </h2>
          <div className={styles.mapLead}>
            {meta ?? 'Bấm vào một ngày để xem chi tiết.'}
          </div>
        </div>
        <div className={styles.legend} role="group" aria-label="Mức cảm xúc">
          {LEGEND.map((key) => (
            <div key={key}>
              <i style={{ background: moodTone[key].color }} />
              {emotionPresentation[key].label}
            </div>
          ))}
        </div>
      </div>

      {jump && sections.length > 1 && (
        <div
          className={styles.jumps}
          role="group"
          aria-label="Đi tới một chặng trên bản đồ"
        >
          {sections.map((section, index) => (
            <button
              key={section.key}
              type="button"
              onClick={() => jumpTo(index)}
            >
              {section.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.mapWrap} ref={wrapRef}>
        <div
          className={styles.mapScroll}
          ref={scrollRef}
          onScroll={() => setPreview(null)}
        >
          <div
            className={styles.mapStage}
            style={
              {
                '--stage-width': `${width}px`,
                aspectRatio: `${width} / ${STAGE_HEIGHT}`,
              } as CSSProperties
            }
          >
            {zones.map((zone, index) => (
              <div
                key={zone.key}
                className={styles.zone}
                data-alt={index % 2 === 1 || undefined}
                style={{ left: percentX(zone.x), width: percentX(zone.width) }}
              >
                {zone.label}
              </div>
            ))}
            <svg
              viewBox={`0 0 ${width} ${STAGE_HEIGHT}`}
              className={styles.road}
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id={`${ids}-road`}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  x2={width}
                  y1="0"
                  y2="0"
                >
                  {stations.map((station) => {
                    const tone = toneOf(station.day.emotionLevel)
                    return tone ? (
                      <stop
                        key={station.x}
                        offset={station.x / width}
                        stopColor={tone.color}
                      />
                    ) : null
                  })}
                </linearGradient>
              </defs>
              {zones.map((zone) =>
                LEVEL_LINES.map((y) => (
                  <line
                    key={`${zone.key}-${y}`}
                    className={styles.levelLine}
                    x1={zone.x + 16}
                    x2={zone.x + zone.width - 16}
                    y1={y}
                    y2={y}
                  />
                )),
              )}
              <path d={path} className={styles.roadBase} />
              <path
                d={path}
                pathLength={1}
                className={styles.roadLine}
                // A gradient without a recorded day has no stops and paints nothing.
                stroke={
                  stations.some(({ day }) => day.emotionLevel !== null)
                    ? `url(#${ids}-road)`
                    : NO_MOOD
                }
              />
            </svg>
            {future.map((item) => (
              <div
                key={item.key}
                className={styles.futureDay}
                style={{ left: percentX(item.x), top: percentY(item.y) }}
                aria-hidden="true"
              >
                {item.dayNumber}
              </div>
            ))}
            {stations.map((station, index) => {
              const { day, dayNumber } = station
              const mood =
                day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
              return (
                <button
                  key={`${station.chapterNumber}-${day.localDate}`}
                  type="button"
                  className={styles.station}
                  data-missing={mood ? undefined : true}
                  data-current={visited === index || undefined}
                  style={
                    {
                      left: percentX(station.x),
                      top: percentY(station.y),
                      '--d': `${Math.min(200 + index * 60, 1400)}ms`,
                      '--station-color':
                        toneOf(day.emotionLevel)?.color ?? NO_MOOD,
                    } as CSSProperties
                  }
                  aria-label={`${jump ? `Chặng ${station.chapterNumber}, ngày` : 'Ngày'} ${dayNumber}, ${dayMonth(day.localDate)}: ${mood?.label ?? 'chưa ghi cảm xúc'}`}
                  aria-haspopup="dialog"
                  onClick={() => openDay(index)}
                  // Mouse only: a tap would flash the preview right before the dialog.
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse')
                      show(index, event.currentTarget)
                  }}
                  onPointerLeave={() => setPreview(null)}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible'))
                      show(index, event.currentTarget)
                  }}
                  onBlur={() => setPreview(null)}
                >
                  <i className={styles.stationDisk}>{dayNumber}</i>
                  <i className={styles.stationDate}>
                    {dayMonth(day.localDate)}
                  </i>
                </button>
              )
            })}
          </div>
        </div>
        {/* Outside the scroller, so it is never clipped. */}
        {preview && detail === null && stations[preview.index] && (
          <DayCard key={preview.index} stations={stations} preview={preview} />
        )}
      </div>

      <div className={styles.mapFoot}>
        {hasMissing
          ? 'Đường càng cao, cảm xúc bạn ghi càng tốt. Ngày viền đứt là ngày chưa ghi.'
          : 'Đường càng cao, cảm xúc bạn ghi càng tốt.'}
      </div>
      {children}
      <DayDetailDialog
        stations={stations}
        index={detail}
        onIndexChange={openDay}
        onClose={() => setDetail(null)}
      />
    </section>
  )
}
