'use client'

import { Check, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react'
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { dayMonth, moodLabel, moodTone, weekdayOf } from '../look-back-copy'
import { compareText, DayDetailDialog } from './DayDetailDialog'
import {
  computeEmotionFilterCounts,
  layoutSky,
  matchesEmotionFilter,
  type MapSection,
  type SkyEmotionFilter,
  type SkyStation,
} from './lookBackLogic'
import { MoodStarGlyph } from './MoodStar'
import { SkyEmotionFilterBar } from './SkyEmotionFilterBar'
import type { EmotionLevel } from './look-back-view-model'
import styles from './ConstellationSky.module.css'

const LEGEND: EmotionLevel[] = [5, 4, 3, 2, 1]
const CARD_WIDTH = 288
// Focus coming back from the closed dialog must not pop the preview open again.
const REFOCUS_MS = 400
const TINTS = { ivory: '#EEF6F2', mint: '#BEEAD7', gold: '#FBE09C' }
const MAX_TWINKLE = 16
const FIREFLIES = [0.11, 0.27, 0.44, 0.62, 0.78, 0.91]

/** The same background stars every render: a function of the sky's size only. */
function ambientStars(width: number, height: number) {
  let seed = Math.round(width * 31 + height * 17)
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const count = Math.min(125, Math.max(62, Math.round(width / 14)))
  return Array.from({ length: count }, (_, id) => {
    const tierRoll = next()
    const tintRoll = next()
    const tier =
      tierRoll > 0.88 ? 'flare' : tierRoll > 0.45 ? 'twinkle' : 'dust'
    const tint = tintRoll > 0.72 ? 'gold' : tintRoll > 0.36 ? 'mint' : 'ivory'
    return {
      id,
      tier,
      color: TINTS[tint],
      x: 14 + next() * (width - 28),
      y: 12 + Math.pow(next(), 0.86) * (height - 56),
      r:
        tier === 'flare'
          ? 2.1 + next() * 0.9
          : tier === 'twinkle'
            ? 1.1 + next() * 0.8
            : 0.65 + next() * 0.55,
      opacity:
        tier === 'flare'
          ? 0.82
          : tier === 'twinkle'
            ? 0.42 + next() * 0.32
            : 0.2 + next() * 0.24,
      delay: `${(next() * 4.8).toFixed(2)}s`,
      duration: `${(3.2 + next() * 3.4).toFixed(2)}s`,
    }
  })
}

/** A four-point flare: the brightest background stars. */
const flare = (x: number, y: number, r: number) =>
  `M ${x} ${y - r * 2.1} C ${x + r * 0.45} ${y - r * 0.45} ${x + r * 0.45} ${y - r * 0.45} ${x + r * 2.1} ${y} C ${x + r * 0.45} ${y + r * 0.45} ${x + r * 0.45} ${y + r * 0.45} ${x} ${y + r * 2.1} C ${x - r * 0.45} ${y + r * 0.45} ${x - r * 0.45} ${y + r * 0.45} ${x - r * 2.1} ${y} C ${x - r * 0.45} ${y - r * 0.45} ${x - r * 0.45} ${y - r * 0.45} ${x} ${y - r * 2.1} Z`

/** A day to come: a thin orbit waiting for its star. Two HTML layers, so the turn is composited. */
function FutureOrb() {
  return (
    <span className={styles.orb} aria-hidden="true">
      <span className={styles.orbit} />
      <span className={styles.orbitCore} />
    </span>
  )
}

type Preview = Readonly<{
  index: number
  left: number
  top: number
  width: number
  place: 'above' | 'below'
}>

/** The quick look beside a star. The dialog holds the same facts, so this one is for the eye only. */
function DayCard({
  stations,
  preview,
}: Readonly<{ stations: readonly SkyStation[]; preview: Preview }>) {
  const { day, dayNumber } = stations[preview.index]
  const mood = day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
  const tone = mood ? moodTone[mood.key] : null
  return (
    <div
      className={styles.dayPreview}
      data-place={preview.place}
      style={{ left: preview.left, top: preview.top, width: preview.width }}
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
              <Plus size={14} aria-hidden="true" /> {day.supportCompleted} hoạt
              động đã làm
            </div>
          )}
          {typeof day.journalEntries === 'number' && (
            <div>
              {day.journalEntries > 0 ? (
                <>
                  <Check size={14} aria-hidden="true" /> Đã viết nhật ký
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

type ConstellationSkyProps = Readonly<{
  title: string
  meta?: ReactNode
  sections: readonly MapSection[]
  /** Several chặng on one sky: every star's name says which chặng it is in, and it keeps scrolling. */
  overview?: boolean
  /** A day was opened: the container may load that chặng's window. */
  onOpenDay?: (chapterNumber: number) => void
}>

/** The emotional road as a night sky: every recorded day is a star, every star opens its day. */
export function ConstellationSky({
  title,
  meta,
  sections,
  overview = false,
  onOpenDay,
}: ConstellationSkyProps) {
  const ids = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const wrapRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const starRefs = useRef<Array<HTMLButtonElement | null>>([])
  const closedAt = useRef(0)
  const [filter, setFilter] = useState<SkyEmotionFilter>('ALL')
  const [replay, setReplay] = useState(0)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [detail, setDetail] = useState<number | null>(null)
  // The day opened last stays selected until another one opens (or the tab changes).
  const [visited, setVisited] = useState<number | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  // The one star in the Tab order; the arrow keys move it.
  const [rove, setRove] = useState<number | null>(null)
  const [viewport, setViewport] = useState(0)
  const [offscreen, setOffscreen] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)

  // A chặng spreads over its panel when it fits; the overview always scrolls.
  const sky = useMemo(
    () => layoutSky(sections, overview ? undefined : viewport || undefined),
    [sections, overview, viewport],
  )
  const { stations, width, height } = sky
  const overflow = viewport > 0 && width > viewport + 1
  const counts = computeEmotionFilterCounts(stations.map(({ day }) => day))
  const filtering = filter !== 'ALL'
  const background = useMemo(() => ambientStars(width, height), [width, height])
  const stagger = Math.min(36, Math.floor(560 / Math.max(1, stations.length)))
  const levelOf = (index: number | null) =>
    index === null ? null : stations[index].day.emotionLevel
  const active = hovered ?? visited
  const firstRecorded = Math.max(
    0,
    stations.findIndex(({ day }) => day.emotionLevel !== null),
  )
  const tabbable = Math.min(
    rove ?? visited ?? firstRecorded,
    Math.max(0, stations.length - 1),
  )
  const moonX = Math.round(width * 0.28)
  // Only a few background stars twinkle; the rest stay still, so the sky costs little to move.
  const lively = useMemo(() => {
    const twinkling = background.filter((star) => star.tier === 'twinkle')
    const every = Math.max(1, Math.ceil(twinkling.length / MAX_TWINKLE))
    return new Set(
      twinkling
        .filter((_, index) => index % every === 0)
        .map((star) => star.id),
    )
  }, [background])

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const sync = () => {
      setViewport(scroller.clientWidth)
      // A card placed for the old size would point at nothing.
      setPreview(null)
    }
    sync()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(sync)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  // A sky nobody can see does not keep its loops running.
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) =>
      setOffscreen(!entry.isIntersecting),
    )
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const scrollBy = (direction: -1 | 1) =>
    scrollRef.current?.scrollBy({
      left: direction * 260,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    })

  const show = (index: number, star: HTMLElement) => {
    const wrap = wrapRef.current?.getBoundingClientRect()
    if (!wrap) return
    const box = star.getBoundingClientRect()
    const cardWidth = Math.min(CARD_WIDTH, wrap.width - 16)
    const half = cardWidth / 2
    const above = stations[index].y > height / 2
    setPreview({
      index,
      left: Math.min(
        Math.max(box.left + box.width / 2 - wrap.left, half),
        Math.max(half, wrap.width - half),
      ),
      // A gap clear of the star, and of the date under it.
      top: (above ? box.top - 10 : box.bottom + 26) - wrap.top,
      width: cardWidth,
      place: above ? 'above' : 'below',
    })
  }
  const openDay = (index: number) => {
    setPreview(null)
    setVisited(index)
    setRove(index)
    setDetail(index)
    onOpenDay?.(stations[index].chapterNumber)
  }
  const focusStar = (index: number) => {
    const target = Math.min(Math.max(index, 0), stations.length - 1)
    const star = starRefs.current[target]
    if (!star) return
    star.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    star.focus({ preventScroll: true })
  }
  const onStarKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const target =
      event.key === 'ArrowRight'
        ? index + 1
        : event.key === 'ArrowLeft'
          ? index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? stations.length - 1
              : null
    if (target === null) return
    event.preventDefault()
    focusStar(target)
  }

  return (
    <div className={styles.journey}>
      <section
        className={styles.card}
        aria-labelledby={`${ids}-title`}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setPreview(null)
        }}
      >
        <div className={styles.head}>
          <div>
            <h2 id={`${ids}-title`} className={styles.title}>
              {title}
            </h2>
            <p className={styles.lead}>
              {meta ??
                'Mỗi đêm là một ánh sao nhỏ. Chạm vào một sao để xem lại ngày đó.'}
            </p>
          </div>
          <div className={styles.tools}>
            <button
              type="button"
              className={styles.tool}
              onClick={() => setReplay((count) => count + 1)}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Vẽ lại chòm sao
            </button>
            {overflow && (
              <>
                <button
                  type="button"
                  className={styles.toolIcon}
                  aria-label="Cuộn bầu trời sang trái"
                  onClick={() => scrollBy(-1)}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={styles.toolIcon}
                  aria-label="Cuộn bầu trời sang phải"
                  onClick={() => scrollBy(1)}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        <SkyEmotionFilterBar
          value={filter}
          counts={counts}
          onChange={setFilter}
        />

        <p id={`${ids}-keys`} className="sr-only">
          Dùng phím mũi tên để chuyển giữa các ngày, Enter để mở ngày.
        </p>
        <div className={styles.wrap} ref={wrapRef}>
          <div
            ref={stageRef}
            className={styles.stage}
            data-paused={offscreen || detail !== null || undefined}
          >
            <div className={styles.aurora} aria-hidden="true" />
            <div className={styles.shootingWrap} aria-hidden="true">
              <span className={styles.shooting} />
            </div>
            <div
              className={styles.scroller}
              role="group"
              aria-label="Bầu trời cảm xúc, mỗi sao là một ngày"
              aria-describedby={`${ids}-keys`}
              ref={scrollRef}
              onScroll={() => setPreview(null)}
            >
              {/* A new key draws the sky again. */}
              <div
                key={replay}
                className={styles.plane}
                style={{ width, height }}
              >
                <div className={styles.ambient} aria-hidden="true">
                  {background
                    .filter((star) => lively.has(star.id))
                    .map((star) => (
                      <span
                        key={star.id}
                        className={styles.twinkle}
                        style={
                          {
                            left: star.x - star.r,
                            top: star.y - star.r,
                            width: star.r * 2,
                            height: star.r * 2,
                            background: star.color,
                            '--twinkle-delay': star.delay,
                            '--twinkle-duration': star.duration,
                            '--twinkle-opacity': star.opacity,
                          } as CSSProperties
                        }
                      />
                    ))}
                  <span
                    className={styles.cloudSlow}
                    style={{ left: moonX - 78, top: 34 }}
                  >
                    <svg width="102" height="20" viewBox="0 0 102 20">
                      <path
                        d="M 0 20 Q 16 8 36 14 Q 54 4 72 15 Q 90 10 102 20 Z"
                        fill="#DDF2EB"
                      />
                    </svg>
                  </span>
                  <span
                    className={styles.cloudReverse}
                    style={{ left: width * 0.66, top: 30 }}
                  >
                    <svg width="126" height="16" viewBox="0 0 126 16">
                      <path
                        d="M 0 16 Q 22 4 46 10 Q 68 0 92 12 Q 112 8 126 16 Z"
                        fill="#DDF2EB"
                      />
                    </svg>
                  </span>
                </div>
                <svg
                  className={styles.svg}
                  viewBox={`0 0 ${width} ${height}`}
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient
                      id={`${ids}-silk`}
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      x2={width}
                      y1="0"
                      y2="0"
                    >
                      <stop
                        offset="0%"
                        stopColor="#8ED8C4"
                        stopOpacity="0.88"
                      />
                      <stop
                        offset="50%"
                        stopColor="#D7EFE4"
                        stopOpacity="0.92"
                      />
                      <stop
                        offset="100%"
                        stopColor="#F9D57C"
                        stopOpacity="0.92"
                      />
                    </linearGradient>
                    <radialGradient
                      id={`${ids}-moon`}
                      cx="50%"
                      cy="50%"
                      r="50%"
                    >
                      <stop
                        offset="0%"
                        stopColor="#FDEAB8"
                        stopOpacity="0.28"
                      />
                      <stop
                        offset="55%"
                        stopColor="#FDEAB8"
                        stopOpacity="0.08"
                      />
                      <stop offset="100%" stopColor="#FDEAB8" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient
                      id={`${ids}-mist`}
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#C8EAE0" stopOpacity="0" />
                      <stop
                        offset="50%"
                        stopColor="#C8EAE0"
                        stopOpacity="0.14"
                      />
                      <stop offset="100%" stopColor="#C8EAE0" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient
                      id={`${ids}-valley`}
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#9CD8C6" stopOpacity="0" />
                      <stop
                        offset="100%"
                        stopColor="#9CD8C6"
                        stopOpacity="0.12"
                      />
                    </linearGradient>
                  </defs>

                  <circle
                    cx={moonX}
                    cy="36"
                    r="44"
                    fill={`url(#${ids}-moon)`}
                  />
                  <path
                    transform={`translate(${moonX} 36)`}
                    d="M 10 -11 A 12 12 0 1 0 18.5 6.5 A 9.6 9.6 0 1 1 10 -11 Z"
                    fill="#FCEBC0"
                    opacity="0.58"
                  />

                  {background.map((star) =>
                    lively.has(star.id) ? null : star.tier === 'flare' ? (
                      <path
                        key={star.id}
                        d={flare(star.x, star.y, star.r * 0.9)}
                        fill={star.color}
                        fillOpacity={star.opacity * 0.85}
                      />
                    ) : (
                      <circle
                        key={star.id}
                        cx={star.x}
                        cy={star.y}
                        r={star.r}
                        fill={star.color}
                        fillOpacity={star.opacity}
                      />
                    ),
                  )}

                  {sky.zones.slice(1).map((zone) => (
                    <rect
                      key={zone.key}
                      x={zone.x - 13}
                      y={24}
                      width={2}
                      height={height - 62}
                      rx={1}
                      fill={`url(#${ids}-mist)`}
                    />
                  ))}

                  {sky.curves.map((curve, index) => {
                    if (curve.future)
                      return (
                        <path
                          key={curve.key}
                          d={curve.d}
                          className={styles.future}
                        />
                      )
                    const hot =
                      active !== null &&
                      (curve.from === active || curve.to === active)
                    const lit =
                      Number(
                        matchesEmotionFilter(levelOf(curve.from), filter),
                      ) +
                      Number(matchesEmotionFilter(levelOf(curve.to), filter))
                    const style = {
                      '--delay': `${Math.min(index * 40, 400)}ms`,
                      '--glow': hot
                        ? 0.38
                        : filtering
                          ? [0.04, 0.12, 0.32][lit]
                          : 0.16,
                      '--core': hot
                        ? 1
                        : filtering
                          ? [0.16, 0.42, 0.92][lit]
                          : 0.78,
                    } as CSSProperties
                    return (
                      <g
                        key={curve.key}
                        style={style}
                        data-hot={hot || undefined}
                      >
                        <path
                          d={curve.d}
                          pathLength={1}
                          className={styles.glow}
                        />
                        <path
                          d={curve.d}
                          pathLength={1}
                          className={styles.core}
                          stroke={`url(#${ids}-silk)`}
                        />
                      </g>
                    )
                  })}

                  <rect
                    x="0"
                    y={height - 68}
                    width={width}
                    height="68"
                    fill={`url(#${ids}-valley)`}
                  />
                  <path
                    d={`M 0 ${height} L 0 ${height - 32} C ${width * 0.16} ${height - 54} ${width * 0.34} ${height - 20} ${width * 0.52} ${height - 38} C ${width * 0.72} ${height - 56} ${width * 0.88} ${height - 24} ${width} ${height - 34} L ${width} ${height} Z`}
                    fill="#0D222B"
                    fillOpacity="0.82"
                  />
                  <path
                    d={`M 0 ${height} L 0 ${height - 18} C ${width * 0.22} ${height - 34} ${width * 0.42} ${height - 10} ${width * 0.64} ${height - 26} C ${width * 0.82} ${height - 38} ${width * 0.94} ${height - 14} ${width} ${height - 20} L ${width} ${height} Z`}
                    fill="#07151C"
                    fillOpacity="0.94"
                  />
                </svg>

                {FIREFLIES.map((ratio, index) => {
                  const x = Math.round(width * ratio)
                  if (x <= 24 || x >= width - 24) return null
                  return (
                    <span
                      key={ratio}
                      className={styles.firefly}
                      aria-hidden="true"
                      style={
                        {
                          left: x - 1.7,
                          top: height - 34 - ((index * 9) % 24) - 1.7,
                          '--delay': `${(index * 0.9).toFixed(1)}s`,
                          '--duration': `${(5.2 + (index % 3) * 1.1).toFixed(1)}s`,
                        } as CSSProperties
                      }
                    />
                  )
                })}

                {sky.zones.map((zone) => (
                  <div
                    key={zone.key}
                    className={styles.zone}
                    style={{ left: zone.x, width: zone.width }}
                  >
                    <span>{zone.label}</span>
                  </div>
                ))}
                {sky.future.map((item) => (
                  <div
                    key={item.key}
                    className={styles.futureSlot}
                    data-muted={filtering || undefined}
                    style={{ left: item.x, top: item.y }}
                    aria-hidden="true"
                  >
                    <FutureOrb />
                    <span className={styles.date}>Ngày {item.dayNumber}</span>
                  </div>
                ))}
                {stations.map((station, index) => {
                  const { day, dayNumber } = station
                  const mood =
                    day.emotionLevel === null
                      ? null
                      : moodLabel(day.emotionLevel)
                  const match = matchesEmotionFilter(day.emotionLevel, filter)
                  return (
                    <button
                      key={`${station.chapterNumber}-${day.localDate}`}
                      ref={(element) => {
                        starRefs.current[index] = element
                      }}
                      type="button"
                      className={styles.star}
                      data-filter={
                        filtering ? (match ? 'match' : 'dim') : undefined
                      }
                      data-lit={day.emotionLevel !== null || undefined}
                      tabIndex={index === tabbable ? 0 : -1}
                      style={
                        {
                          left: station.x,
                          top: station.y,
                          '--delay': `${Math.min(index * stagger, 560)}ms`,
                          '--breath-delay': `${((index * 0.65) % 4.4).toFixed(2)}s`,
                          '--breath-dur': `${(5.6 + (index % 4) * 0.55).toFixed(2)}s`,
                        } as CSSProperties
                      }
                      aria-label={`${overview ? `Chặng ${station.chapterNumber}, ngày` : 'Ngày'} ${dayNumber}, ${dayMonth(day.localDate)}: ${mood?.label ?? 'chưa ghi cảm xúc'}`}
                      aria-haspopup="dialog"
                      aria-current={visited === index ? 'true' : undefined}
                      onClick={() => openDay(index)}
                      onKeyDown={(event) => onStarKeyDown(event, index)}
                      onPointerEnter={(event) => {
                        setHovered(index)
                        // Mouse only: a tap would flash the preview right before the dialog.
                        if (event.pointerType === 'mouse')
                          show(index, event.currentTarget)
                      }}
                      onPointerLeave={() => {
                        setHovered((now) => (now === index ? null : now))
                        setPreview(null)
                      }}
                      onFocus={(event) => {
                        setRove(index)
                        setHovered(index)
                        if (
                          event.currentTarget.matches(':focus-visible') &&
                          Date.now() - closedAt.current > REFOCUS_MS
                        )
                          show(index, event.currentTarget)
                      }}
                      onBlur={() => {
                        setHovered((now) => (now === index ? null : now))
                        setPreview(null)
                      }}
                    >
                      <span className={styles.starIn}>
                        <span className={styles.halo}>
                          <MoodStarGlyph
                            level={day.emotionLevel}
                            animated
                            motionOffset={index}
                          />
                        </span>
                        <span className={styles.date}>
                          {dayMonth(day.localDate)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
          {/* Outside the scroller, so it is never clipped. */}
          {preview && detail === null && stations[preview.index] && (
            <DayCard
              key={preview.index}
              stations={stations}
              preview={preview}
            />
          )}
        </div>

        <div className={styles.foot}>
          <div
            className={styles.legend}
            role="group"
            aria-label="Chú thích ánh sao cảm xúc"
          >
            {LEGEND.map((level) => (
              <span key={level}>
                <i aria-hidden="true">
                  <MoodStarGlyph level={level} size={17} />
                </i>
                {moodLabel(level).label}
              </span>
            ))}
            <span>
              <i aria-hidden="true">
                <MoodStarGlyph level={null} size={13} />
              </i>
              Chưa ghi
            </span>
          </div>
          <p className={styles.caption}>
            Sao càng cao và càng sáng, cảm xúc bạn ghi càng nhẹ nhõm.
          </p>
        </div>
      </section>

      <DayDetailDialog
        stations={stations}
        index={detail}
        onIndexChange={openDay}
        onClose={() => {
          closedAt.current = Date.now()
          setDetail(null)
        }}
      />
    </div>
  )
}
