import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { buildHorizon3DNodes } from './constellationLogic'
import { HorizonScene3D } from './HorizonScene3D'
import {
  computeScrollChapterIndex,
  formatPaddedDate,
  getDefaultSelectedDayIndexForSegment,
  getEmotionAriaLabel,
  type HorizonChapterSegment,
} from './lookBackLogic'
import { EMOTION_LABELS, type EmotionLevel } from './look-back-view-model'
import { getWeatherToneClass, WeatherGlyph } from './WeatherGlyph'
import styles from './HorizonStrip.module.css'

interface HorizonStripProps {
  segments: HorizonChapterSegment[]
}

interface ContourSegment {
  d: string
  bridged: boolean
}

interface ContourGeometry {
  width: number
  height: number
  paths: ContourSegment[]
}

interface FlatDayItem {
  index: number
  segmentIndex: number
  chapterLabel: string
  localDate: string
  emotionLevel: EmotionLevel | null
}

function getElevationClass(level: EmotionLevel | null): keyof typeof styles {
  switch (level) {
    case 1:
      return 'elev1'
    case 2:
      return 'elev2'
    case 3:
      return 'elev3'
    case 4:
      return 'elev4'
    case 5:
      return 'elev5'
    case null:
      return 'elevEmpty'
  }
}

export function HorizonStrip({ segments }: HorizonStripProps) {
  const skyCanvasRef = useRef<HTMLDivElement | null>(null)
  const scrollRegionRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const dayButtonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const dragStateRef = useRef<{
    active: boolean
    startX: number
    startScrollLeft: number
    didDrag: boolean
  }>({ active: false, startX: 0, startScrollLeft: 0, didDrag: false })
  const programmaticTargetRef = useRef<number | null>(null)
  const programmaticTimerRef = useRef<number>(0)
  const scrollRafRef = useRef<number>(0)

  const flatDays = useMemo<FlatDayItem[]>(() => {
    const list: FlatDayItem[] = []
    segments.forEach((seg, segIdx) => {
      for (const day of seg.days) {
        list.push({
          index: list.length,
          segmentIndex: segIdx,
          chapterLabel: seg.label,
          localDate: day.localDate,
          emotionLevel: day.emotionLevel,
        })
      }
    })
    return list
  }, [segments])

  const initialDayIndex = useMemo(
    () => getDefaultSelectedDayIndexForSegment(segments, 0),
    [segments],
  )

  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(0)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(
    initialDayIndex,
  )
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const [scrollProgress, setScrollProgress] = useState<number>(0)
  const [activeScreenRatio, setActiveScreenRatio] = useState<number | null>(
    null,
  )
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [contour, setContour] = useState<ContourGeometry>({
    width: 0,
    height: 124,
    paths: [],
  })

  // New data: back to the first chặng and the default day.
  const [shownInitial, setShownInitial] = useState(initialDayIndex)
  if (shownInitial !== initialDayIndex) {
    setShownInitial(initialDayIndex)
    setActiveChapterIdx(0)
    setSelectedIndex(initialDayIndex)
    setScrollProgress(0)
  }
  useEffect(() => {
    if (scrollRegionRef.current) scrollRegionRef.current.scrollLeft = 0
  }, [initialDayIndex])

  const activeIndex = hoveredIndex ?? selectedIndex
  const activeIndexRef = useRef<number | null>(activeIndex)
  useEffect(() => {
    activeIndexRef.current = activeIndex
  }, [activeIndex])
  const activeDay =
    activeIndex !== null ? (flatDays[activeIndex] ?? null) : null
  const activeSegment = segments[activeChapterIdx] ?? segments[0]

  const horizonNodes3D = useMemo(
    () => buildHorizon3DNodes(segments),
    [segments],
  )

  const measureActiveScreenRatio = useCallback((idx: number | null) => {
    const skyEl = skyCanvasRef.current
    if (!skyEl || idx === null) {
      setActiveScreenRatio(null)
      return
    }
    const btn = dayButtonRefs.current[idx]
    if (!btn) {
      setActiveScreenRatio(null)
      return
    }
    const skyRect = skyEl.getBoundingClientRect()
    if (skyRect.width <= 0) return
    const btnRect = btn.getBoundingClientRect()
    const ratio =
      (btnRect.left + btnRect.width / 2 - skyRect.left) / skyRect.width
    if (ratio >= -0.05 && ratio <= 1.05) {
      setActiveScreenRatio(Math.max(0, Math.min(1, ratio)))
    }
  }, [])

  useLayoutEffect(() => {
    const trackEl = trackRef.current
    const scrollEl = scrollRegionRef.current
    if (!trackEl) return

    const measure = () => {
      const buttons = Array.from(
        trackEl.querySelectorAll<HTMLButtonElement>(
          '[data-horizon-day="true"]',
        ),
      )
      const recordedPoints: Array<{ idx: number; x: number; y: number }> = []

      buttons.forEach((btn, idx) => {
        if (btn.dataset.recorded !== 'true') return
        let x = btn.offsetWidth / 2
        let y = btn.offsetHeight / 2
        let el: HTMLElement | null = btn
        while (el && el !== trackEl) {
          x += el.offsetLeft
          y += el.offsetTop
          el = el.offsetParent as HTMLElement | null
        }
        recordedPoints.push({ idx, x, y })
      })

      const paths: ContourSegment[] = []
      for (let i = 1; i < recordedPoints.length; i += 1) {
        const prev = recordedPoints[i - 1]
        const curr = recordedPoints[i]
        const cx = (prev.x + curr.x) / 2
        paths.push({
          d: `M ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`,
          bridged: curr.idx - prev.idx > 1,
        })
      }

      setContour({
        width: Math.max(trackEl.scrollWidth, trackEl.clientWidth, 1),
        height: 124,
        paths,
      })
      measureActiveScreenRatio(activeIndex)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(trackEl)
    if (scrollEl) observer.observe(scrollEl)
    return () => observer.disconnect()
  }, [segments, activeIndex, measureActiveScreenRatio])

  useEffect(() => {
    measureActiveScreenRatio(activeIndex)
  }, [activeIndex, activeChapterIdx, measureActiveScreenRatio])

  const scrollToChapter = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(targetIdx, segments.length - 1))
      const scrollEl = scrollRegionRef.current
      programmaticTargetRef.current = clamped
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current)
      }
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticTargetRef.current = null
        measureActiveScreenRatio(activeIndexRef.current)
      }, 650)

      setActiveChapterIdx(clamped)
      const nextDay = getDefaultSelectedDayIndexForSegment(segments, clamped)
      if (nextDay !== null) {
        setSelectedIndex(nextDay)
      }
      setHoveredIndex(null)

      if (scrollEl) {
        const targetLeft = clamped * scrollEl.clientWidth
        scrollEl.scrollTo({ left: targetLeft, behavior: 'smooth' })
        const maxScroll = Math.max(
          scrollEl.scrollWidth - scrollEl.clientWidth,
          1,
        )
        setScrollProgress(
          segments.length > 1 ? Math.min(targetLeft / maxScroll, 1) : 0,
        )
      }
    },
    [segments, measureActiveScreenRatio],
  )

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current) {
      window.cancelAnimationFrame(scrollRafRef.current)
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      const scrollEl = scrollRegionRef.current
      if (!scrollEl || scrollEl.clientWidth <= 0) return
      const maxScroll = Math.max(scrollEl.scrollWidth - scrollEl.clientWidth, 0)
      const nextProgress = maxScroll > 0 ? scrollEl.scrollLeft / maxScroll : 0
      setScrollProgress(Math.max(0, Math.min(1, nextProgress)))

      if (programmaticTargetRef.current !== null) {
        const targetLeft = programmaticTargetRef.current * scrollEl.clientWidth
        if (Math.abs(scrollEl.scrollLeft - targetLeft) < 12) {
          programmaticTargetRef.current = null
          measureActiveScreenRatio(activeIndexRef.current)
        } else {
          measureActiveScreenRatio(activeIndexRef.current)
          return
        }
      }

      const nextChapter = computeScrollChapterIndex(
        scrollEl.scrollLeft,
        scrollEl.clientWidth,
        segments.length,
      )

      setActiveChapterIdx((prevChapter) => {
        if (prevChapter !== nextChapter) {
          const nextDay = getDefaultSelectedDayIndexForSegment(
            segments,
            nextChapter,
          )
          if (nextDay !== null) {
            setSelectedIndex(nextDay)
            measureActiveScreenRatio(nextDay)
          }
          setHoveredIndex(null)
          return nextChapter
        }
        measureActiveScreenRatio(activeIndexRef.current)
        return prevChapter
      })
    })
  }, [segments, measureActiveScreenRatio])

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current)
      }
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current)
      }
    }
  }, [])

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const scrollEl = scrollRegionRef.current
    if (!scrollEl) return
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollEl.scrollLeft,
      didDrag: false,
    }
    setIsDragging(true)
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    const scrollEl = scrollRegionRef.current
    if (!state.active || !scrollEl) return
    const dx = e.clientX - state.startX
    if (Math.abs(dx) > 6) {
      state.didDrag = true
    }
    if (state.didDrag) {
      scrollEl.scrollLeft = state.startScrollLeft - dx
    }
  }

  const handlePointerEnd = () => {
    if (!dragStateRef.current.active) return
    const didDrag = dragStateRef.current.didDrag
    dragStateRef.current.active = false
    setIsDragging(false)
    if (
      didDrag &&
      scrollRegionRef.current &&
      scrollRegionRef.current.clientWidth > 0
    ) {
      const snapped = computeScrollChapterIndex(
        scrollRegionRef.current.scrollLeft,
        scrollRegionRef.current.clientWidth,
        segments.length,
      )
      scrollToChapter(snapped)
    }
  }

  const handleDayKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (flatDays.length <= 1) return
    let nextIdx: number | null = null
    if (e.key === 'ArrowRight') {
      nextIdx = Math.min(idx + 1, flatDays.length - 1)
    } else if (e.key === 'ArrowLeft') {
      nextIdx = Math.max(idx - 1, 0)
    } else if (e.key === 'Home') {
      nextIdx = 0
    } else if (e.key === 'End') {
      nextIdx = flatDays.length - 1
    }
    if (nextIdx !== null && nextIdx !== idx) {
      e.preventDefault()
      setSelectedIndex(nextIdx)
      const targetSeg = flatDays[nextIdx]?.segmentIndex
      if (targetSeg !== undefined && targetSeg !== activeChapterIdx) {
        scrollToChapter(targetSeg)
      }
      dayButtonRefs.current[nextIdx]?.focus()
    }
  }

  // Index of each chặng's first day in the flat day list.
  const segmentStarts = segments.map((_, i) =>
    segments.slice(0, i).reduce((sum, s) => sum + s.days.length, 0),
  )

  return (
    <section aria-labelledby="horizon-heading" className={styles.card}>
      <div className={styles.header}>
        <div className={styles.headerLead}>
          <div className={styles.titleRow}>
            <h2 id="horizon-heading" className={styles.title}>
              Đường chân trời
            </h2>
            {activeSegment && (
              <span className={styles.chapterScopeTag}>
                {activeSegment.label} · {activeSegment.dateRangeLabel}
              </span>
            )}
          </div>
          <p className={styles.subtitle}>
            Phóng cận từng chặng 14 ngày — chạm từng ngày hoặc lướt ngang để
            sang chặng tiếp theo.
          </p>
        </div>

        {activeDay && (
          <div className={styles.inspector} aria-live="polite">
            <span
              className={`${styles.inspectorIcon} ${
                styles[
                  getWeatherToneClass(
                    activeDay.emotionLevel,
                  ) as keyof typeof styles
                ]
              }`}
            >
              {activeDay.emotionLevel !== null ? (
                <WeatherGlyph level={activeDay.emotionLevel} size={15} />
              ) : (
                <span className={styles.emptyDot} aria-hidden="true" />
              )}
            </span>
            <div className={styles.inspectorText}>
              <span className={styles.inspectorMeta}>
                {formatPaddedDate(activeDay.localDate)} ·{' '}
                {activeDay.chapterLabel}
              </span>
              <span className={styles.inspectorMood}>
                {activeDay.emotionLevel !== null
                  ? EMOTION_LABELS[activeDay.emotionLevel]
                  : 'không ghi'}
              </span>
            </div>
          </div>
        )}
      </div>

      <div ref={skyCanvasRef} className={styles.skyCanvas}>
        <HorizonScene3D
          nodes={horizonNodes3D}
          activeIndex={activeIndex}
          activeScreenRatio={activeScreenRatio}
          scrollProgress={scrollProgress}
        />

        <div
          ref={scrollRegionRef}
          onScroll={handleScroll}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          className={`${styles.scrollRegion} ${isDragging ? styles.scrollRegionDragging : ''}`}
          role="region"
          aria-label="Dải thời tiết cảm xúc phóng cận từng chặng, cuộn ngang để chuyển chặng"
        >
          <div ref={trackRef} className={styles.track}>
            {contour.paths.length > 0 && contour.width > 0 && (
              <svg
                viewBox={`0 0 ${contour.width} ${contour.height}`}
                className={styles.horizonCurveSvg}
                style={{ width: contour.width, height: contour.height }}
                aria-hidden="true"
              >
                {contour.paths.map((seg, i) => (
                  <g key={i}>
                    {!seg.bridged && (
                      <path
                        d={seg.d}
                        fill="none"
                        stroke="rgba(27, 94, 58, 0.14)"
                        strokeWidth={5.5}
                        strokeLinecap="round"
                      />
                    )}
                    <path
                      d={seg.d}
                      fill="none"
                      stroke={seg.bridged ? '#8aa796' : '#2d6e4c'}
                      strokeWidth={seg.bridged ? 1.4 : 1.9}
                      strokeLinecap="round"
                      strokeDasharray={seg.bridged ? '3 5' : 'none'}
                      className={
                        seg.bridged
                          ? styles.curvePathBridged
                          : styles.curvePathAnimated
                      }
                      style={
                        {
                          '--path-delay': `${Math.min(i * 20, 320)}ms`,
                        } as CSSProperties
                      }
                      opacity={seg.bridged ? 0.62 : 0.78}
                    />
                  </g>
                ))}
              </svg>
            )}

            {segments.map((segment, segIdx) => {
              const futureSlotCount = segment.isRunning
                ? Math.max(0, 14 - segment.days.length)
                : 0

              return (
                <div
                  key={segment.chapterNumber}
                  className={`${styles.segment} ${segIdx > 0 ? styles.segmentWithDivider : ''}`}
                >
                  <div className={styles.daysGrid}>
                    {segment.days.map((day, dayInChapterIdx) => {
                      const idx = segmentStarts[segIdx] + dayInChapterIdx
                      const delayMs = Math.min(dayInChapterIdx * 18, 280)
                      const ariaLabel = getEmotionAriaLabel(
                        day.localDate,
                        day.emotionLevel,
                      )
                      const toneKey = getWeatherToneClass(
                        day.emotionLevel,
                      ) as keyof typeof styles
                      const elevKey = getElevationClass(day.emotionLevel)
                      const isRecorded = day.emotionLevel !== null
                      const isActive = activeIndex === idx
                      const dateTick = formatPaddedDate(day.localDate)
                      const showMobileTick =
                        dayInChapterIdx === 0 ||
                        dayInChapterIdx === 6 ||
                        dayInChapterIdx === segment.days.length - 1

                      return (
                        <div key={day.localDate} className={styles.dayColumn}>
                          <div
                            className={`${styles.dayCell} ${styles[elevKey]}`}
                          >
                            <button
                              ref={(el) => {
                                dayButtonRefs.current[idx] = el
                              }}
                              type="button"
                              data-horizon-day="true"
                              data-recorded={isRecorded ? 'true' : 'false'}
                              aria-label={ariaLabel}
                              aria-pressed={selectedIndex === idx}
                              onMouseEnter={() => setHoveredIndex(idx)}
                              onMouseLeave={() =>
                                setHoveredIndex((cur) =>
                                  cur === idx ? null : cur,
                                )
                              }
                              onClick={() => {
                                if (dragStateRef.current.didDrag) return
                                setSelectedIndex(idx)
                                if (segIdx !== activeChapterIdx) {
                                  setActiveChapterIdx(segIdx)
                                }
                              }}
                              onFocus={() => setSelectedIndex(idx)}
                              onKeyDown={(e) => handleDayKeyDown(e, idx)}
                              className={`${styles.dayButton} ${
                                isActive ? styles.dayButtonActive : ''
                              }`}
                            >
                              <span
                                className={`${styles.dayMedallion} ${styles[toneKey]} ${
                                  isActive ? styles.dayMedallionActive : ''
                                } ${isRecorded ? styles.dayMedallionRecorded : ''}`}
                                style={
                                  {
                                    '--reveal-delay': `${delayMs}ms`,
                                  } as CSSProperties
                                }
                              >
                                {day.emotionLevel !== null ? (
                                  <WeatherGlyph
                                    level={day.emotionLevel}
                                    size={17}
                                  />
                                ) : (
                                  <span
                                    className={styles.emptyDot}
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                            </button>
                          </div>

                          <span
                            className={`${styles.dayDateTick} ${
                              showMobileTick
                                ? styles.dayDateTickMobileVisible
                                : ''
                            } ${isActive ? styles.dayDateTickActive : ''}`}
                            aria-hidden="true"
                          >
                            {dateTick}
                          </span>
                        </div>
                      )
                    })}

                    {Array.from({ length: futureSlotCount }).map((_, fIdx) => (
                      <div
                        key={`future-${fIdx}`}
                        className={styles.dayColumn}
                        aria-hidden="true"
                      >
                        <div
                          className={`${styles.dayCell} ${styles.elevEmpty}`}
                        >
                          <span className={styles.futureBeacon} />
                        </div>
                        <span className={styles.dayDateTick}>
                          {`N${segment.days.length + fIdx + 1}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Chapter Pager & Swipe Controls */}
      <div className={styles.pagerRow}>
        <div
          className={styles.pagerNav}
          role="group"
          aria-label="Chuyển chặng trên đường chân trời"
        >
          <button
            type="button"
            onClick={() => scrollToChapter(activeChapterIdx - 1)}
            disabled={activeChapterIdx <= 0}
            aria-label="Xem chặng trước"
            className={styles.pagerArrow}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>

          <div className={styles.pagerChapters}>
            {segments.map((seg, idx) => {
              const isCurrent = idx === activeChapterIdx
              return (
                <button
                  key={seg.chapterNumber}
                  type="button"
                  onClick={() => scrollToChapter(idx)}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={`${styles.pagerChapterBtn} ${
                    isCurrent ? styles.pagerChapterBtnActive : ''
                  }`}
                >
                  <span className={styles.pagerChapterName}>{seg.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollToChapter(activeChapterIdx + 1)}
            disabled={activeChapterIdx >= segments.length - 1}
            aria-label="Xem chặng tiếp theo"
            className={styles.pagerArrow}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.legend} aria-hidden="true">
          <span className={styles.legendItem}>
            <WeatherGlyph level={1} size={13} /> {EMOTION_LABELS[1]}
          </span>
          <span className={styles.legendItem}>
            <WeatherGlyph level={2} size={13} /> {EMOTION_LABELS[2]}
          </span>
          <span className={styles.legendItem}>
            <WeatherGlyph level={3} size={13} /> {EMOTION_LABELS[3]}
          </span>
          <span className={styles.legendItem}>
            <WeatherGlyph level={4} size={13} /> {EMOTION_LABELS[4]}
          </span>
          <span className={styles.legendItem}>
            <WeatherGlyph level={5} size={13} /> {EMOTION_LABELS[5]}
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} /> không ghi
          </span>
        </div>
      </div>
    </section>
  )
}
