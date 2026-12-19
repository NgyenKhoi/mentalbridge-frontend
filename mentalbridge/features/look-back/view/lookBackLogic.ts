import {
  EMOTION_LABELS,
  FEELING_LABELS,
  INSTRUMENT_LABELS,
  LEVEL_LABELS,
  type BaselineReading,
  type ChangedAspect,
  type ChapterData,
  type ChapterDayEntry,
  type EmotionLevel,
  type FeelingOption,
  type HelpfulActivityEntry,
  type LookBackPayload,
  type NextStepAction,
  type ScreeningInstrument,
  type ScreeningLevel,
} from './look-back-view-model'

/** One stretch of the sky: a week of a chặng, or a whole chặng in the overview. */
export interface MapSection {
  key: string
  /** Shown in the corner of the section's area, e.g. "Tuần 1 (19/11 - 25/11)". */
  label: string
  chapterNumber: number
  /** The first day's number inside its chặng. */
  firstDay: number
  days: ChapterDayEntry[]
  /** Days of a running chặng that have not come yet. */
  futureDays?: number
}

/** A day the user can open; the day dialog walks through these. */
export interface MapStation {
  day: ChapterDayEntry
  dayNumber: number
  chapterNumber: number
}

export interface SideBySideComparison {
  text: string
}

export interface ScreeningProgressionRow {
  instrument: ScreeningInstrument
  instrumentLabel: string
  startLabel: string
  startScore: number
  latestLabel: string
  latestScore: number
}

export interface NextStepCardSpec {
  action: NextStepAction
  title: string
  description: string
  buttonLabel: string
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${Number(parts[2])}/${Number(parts[1])}`
}

export function formatPaddedDate(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}`
}

/** Calendar arithmetic on a local `YYYY-MM-DD` date (UTC midnight, so no timezone shift). */
function addIsoDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function formatChapterDateRange(
  startIso: string,
  endIso: string,
): string {
  const [, sm, sd] = startIso.split('-').map(Number)
  const [, em, ed] = endIso.split('-').map(Number)
  if (sm === em) {
    return `${sd}–${ed}/${em}`
  }
  return `${sd}/${sm}–${ed}/${em}`
}

export function hasClosedChapters(data: LookBackPayload): boolean {
  return data.chapters.some((ch) => ch.closed)
}

export function countRecordedDays(days: ChapterDayEntry[]): number {
  return days.filter((d) => d.emotionLevel !== null).length
}

export function isSparseChapter(days: ChapterDayEntry[]): boolean {
  return countRecordedDays(days) < 5
}

/** One section per chặng: the whole road since the first one, the running one up to today. */
export function buildOverviewSections(data: LookBackPayload): MapSection[] {
  const sections: MapSection[] = data.chapters.map((ch) => ({
    key: `chapter-${ch.number}`,
    label: `Chặng ${ch.number} (${formatChapterDateRange(ch.startLocalDate, ch.endLocalDate)})`,
    chapterNumber: ch.number,
    firstDay: 1,
    days: ch.days,
  }))
  if (data.running?.days?.length)
    sections.push({
      key: 'running',
      label: `Chặng ${data.running.number} (từ ${formatShortDate(data.running.startLocalDate)})`,
      chapterNumber: data.running.number,
      firstDay: 1,
      days: data.running.days.slice(0, data.running.currentDay),
    })
  return sections.filter((section) => section.days.length > 0)
}

/** The two weeks of one chặng; a legacy chặng longer than 14 days keeps its extra days in the second. */
export function buildWeekSections(
  chapterNumber: number,
  days: ChapterDayEntry[],
  options: {
    weekMood?: { first: string; second: string }
    lengthDays?: number
  } = {},
): MapSection[] {
  const future = Math.max(0, (options.lengthDays ?? 0) - days.length)
  const week = (
    index: 1 | 2,
    weekDays: ChapterDayEntry[],
    futureDays: number,
    mood?: string,
  ): MapSection => {
    // The range covers the days to come too: a running week shows its whole span, not just up to today.
    const start =
      weekDays[0]?.localDate ??
      (days[0] && addIsoDays(days[0].localDate, (index - 1) * 7))
    const end = weekDays.length
      ? addIsoDays(weekDays[weekDays.length - 1].localDate, futureDays)
      : start && addIsoDays(start, futureDays - 1)
    return {
      key: `week-${index}`,
      label: [
        `Tuần ${index}`,
        start &&
          end &&
          ` (${formatPaddedDate(start)} - ${formatPaddedDate(end)})`,
        mood && `, thường ở mức ${mood}`,
      ]
        .filter(Boolean)
        .join(''),
      chapterNumber,
      firstDay: index === 1 ? 1 : 8,
      days: weekDays,
      futureDays,
    }
  }
  const first = days.slice(0, 7)
  const firstFuture = Math.min(future, 7 - first.length)
  return [
    week(1, first, firstFuture, options.weekMood?.first),
    week(2, days.slice(7), future - firstFuture, options.weekMood?.second),
  ].filter((section) => section.days.length + (section.futureDays ?? 0) > 0)
}

export function getTopHelpfulActivities(
  chapters: ChapterData[],
  limit = 3,
): HelpfulActivityEntry[] {
  const collected: HelpfulActivityEntry[] = []
  const seenTitles = new Set<string>()

  const prioritized = chapters
    .flatMap((ch) => ch.helpfulActivities ?? [])
    .sort((a, b) => {
      const rankA = a.helpfulness === 'VERY_HELPFUL' ? 0 : 1
      const rankB = b.helpfulness === 'VERY_HELPFUL' ? 0 : 1
      return rankA - rankB
    })

  for (const item of prioritized) {
    if (seenTitles.has(item.title)) continue
    seenTitles.add(item.title)
    collected.push(item)
    if (collected.length >= limit) break
  }

  return collected
}

export function getOverviewScreeningRows(
  baseline: BaselineReading[],
  chapters: ChapterData[],
): ScreeningProgressionRow[] {
  return baseline.map((base) => {
    let latestLevel: ScreeningLevel = base.level
    let latestScore: number = base.score

    for (const ch of chapters) {
      const match = ch.screening.find((s) => s.instrument === base.instrument)
      if (match) {
        latestLevel = match.current.level
        latestScore = match.current.score
      }
    }

    return {
      instrument: base.instrument,
      instrumentLabel: INSTRUMENT_LABELS[base.instrument],
      startLabel: LEVEL_LABELS[base.level],
      startScore: base.score,
      latestLabel: LEVEL_LABELS[latestLevel],
      latestScore,
    }
  })
}

/**
 * Returns a calm non-judgmental side-by-side comparison ONLY when user feeling
 * and at least one screening scale move in opposite directions.
 */
export function getChapterComparison(
  chapter: ChapterData,
): SideBySideComparison | null {
  if (!chapter.feeling || chapter.screening.length === 0) {
    return null
  }

  const feelingLabel = FEELING_LABELS[chapter.feeling]

  if (chapter.feeling === 'BETTER') {
    const increased = chapter.screening.find((s) => s.direction === 'INCREASED')
    if (increased) {
      return {
        text: `Bạn thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[increased.instrument]} thì nhích lên. Cả hai đều đáng để ý.`,
      }
    }
  }

  if (chapter.feeling === 'MORE_DIFFICULT') {
    const decreased = chapter.screening.find((s) => s.direction === 'DECREASED')
    if (decreased) {
      return {
        text: `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[decreased.instrument]} thì dịu xuống một chút. Cả hai đều đáng để ý.`,
      }
    }
  }

  if (chapter.feeling === 'ABOUT_THE_SAME') {
    const shifted = chapter.screening.find((s) => s.direction !== 'UNCHANGED')
    if (shifted) {
      const shiftPhrase =
        shifted.direction === 'INCREASED' ? 'nhích lên' : 'dịu xuống'
      return {
        text: `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[shifted.instrument]} có ${shiftPhrase}. Cả hai đều đáng để ý.`,
      }
    }
  }

  return null
}

export function getNextStepSpec(nextStep: NextStepAction): NextStepCardSpec {
  switch (nextStep) {
    case 'PLAN':
      return {
        action: 'PLAN',
        title: 'Nhịp tiếp theo cho bạn',
        description:
          'Xem lại các hoạt động nhỏ đang phù hợp hoặc điều chỉnh nhịp cho chặng này.',
        buttonLabel: 'Xem kế hoạch chặng này',
      }
    case 'SUPPORT':
      return {
        action: 'SUPPORT',
        title: 'Cân bằng lại cùng sự hỗ trợ phù hợp',
        description:
          'Xem lại hướng hỗ trợ của bạn; ở đó có cả lối tới chuyên gia khi cần.',
        buttonLabel: 'Xem hướng hỗ trợ',
      }
    case 'CHECK_IN':
      return {
        action: 'CHECK_IN',
        title: 'Ghi lại cảm xúc hôm nay',
        description:
          'Một chấm nhỏ cho ngày hôm nay để giữ mạch nhìn lại đều đặn theo nhịp của bạn.',
        buttonLabel: 'Ghi cảm xúc hôm nay',
      }
  }
}

export function toggleChangedAspect(
  current: ChangedAspect[],
  toggled: ChangedAspect,
): ChangedAspect[] {
  if (toggled === 'NOTHING_YET') {
    return current.includes('NOTHING_YET') ? [] : ['NOTHING_YET']
  }

  const withoutNothing = current.filter((item) => item !== 'NOTHING_YET')
  if (withoutNothing.includes(toggled)) {
    return withoutNothing.filter((item) => item !== toggled)
  }

  if (withoutNothing.length >= 2) {
    return withoutNothing
  }

  return [...withoutNothing, toggled]
}

export function isAspectDimmed(
  selected: ChangedAspect[],
  candidate: ChangedAspect,
): boolean {
  if (candidate === 'NOTHING_YET') return false
  if (selected.includes(candidate)) return false
  const nonNothingCount = selected.filter(
    (item) => item !== 'NOTHING_YET',
  ).length
  return nonNothingCount >= 2
}

export function applyChapterCloseDraft(
  payload: LookBackPayload,
  chapterNumber: number,
  draft: {
    feeling: FeelingOption
    changedAspects: ChangedAspect[]
    helpfulContext: string
    difficultContext: string
  },
): LookBackPayload {
  const updatedChapters = payload.chapters.map((ch) => {
    if (ch.number !== chapterNumber) return ch
    return {
      ...ch,
      feeling: draft.feeling,
      changedAspects: draft.changedAspects,
      helpfulContext: draft.helpfulContext.trim() || undefined,
      difficultContext: draft.difficultContext.trim() || undefined,
    }
  })

  const nextReviewDue =
    payload.reviewDue?.chapterNumber === chapterNumber
      ? null
      : payload.reviewDue

  return {
    ...payload,
    reviewDue: nextReviewDue,
    chapters: updatedChapters,
  }
}

// --- The constellation sky: filter, layout and trend --------------------------------

export type SkyEmotionFilter = 'ALL' | 'BRIGHT' | 'CARE' | EmotionLevel

export interface EmotionFilterCounts {
  all: number
  bright: number
  care: number
  byLevel: Record<EmotionLevel, number>
}

export function matchesEmotionFilter(
  emotionLevel: EmotionLevel | null,
  filter: SkyEmotionFilter,
): boolean {
  if (filter === 'ALL') return true
  if (emotionLevel === null) return false
  if (filter === 'BRIGHT') return emotionLevel >= 4
  if (filter === 'CARE') return emotionLevel <= 2
  return emotionLevel === filter
}

export function computeEmotionFilterCounts(
  days: ReadonlyArray<{ emotionLevel: EmotionLevel | null }>,
): EmotionFilterCounts {
  const counts: EmotionFilterCounts = {
    all: 0,
    bright: 0,
    care: 0,
    byLevel: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  }
  for (const { emotionLevel } of days) {
    if (emotionLevel === null) continue
    counts.all += 1
    counts.byLevel[emotionLevel] += 1
    if (emotionLevel >= 4) counts.bright += 1
    else if (emotionLevel <= 2) counts.care += 1
  }
  return counts
}

export function getEmotionFilterSummary(
  filter: SkyEmotionFilter,
  matchCount: number,
): string | null {
  if (filter === 'ALL') return null
  if (matchCount === 0) {
    if (filter === 'BRIGHT')
      return 'Chưa có ngày vui nào được ghi trong giai đoạn này.'
    if (filter === 'CARE')
      return 'Không có ngày nào ở mức cần chăm sóc trong giai đoạn này.'
    return `Không có ngày nào ở mức “${EMOTION_LABELS[filter]}” trong giai đoạn này.`
  }
  if (filter === 'BRIGHT')
    return `Đang làm nổi bật ${matchCount} ngày vui (${EMOTION_LABELS[5]} · ${EMOTION_LABELS[4]}). Chạm vào từng sao sáng để xem lại điều gì đã nâng đỡ bạn.`
  if (filter === 'CARE')
    return `Đang làm nổi bật ${matchCount} ngày cần chăm sóc (${EMOTION_LABELS[2]} · ${EMOTION_LABELS[1]}). Nhẹ nhàng nhìn lại để hiểu điều mình cần.`
  return `Đang làm nổi bật ${matchCount} ngày ở mức “${EMOTION_LABELS[filter]}”. Chạm vào sao sáng để mở lại ngày đó.`
}

// Drawing units of the sky: a chặng keeps SKY_STEP per day unless it can spread over its panel.
export const SKY_STEP = 72
export const SKY_HEIGHT = 310
const SKY_SIDE = 12
const SKY_SECTION_GAP = 24
// A one-day section still has room for its label.
const SKY_MIN_SECTION_DAYS = 4
// Below this a chặng is not squeezed to fit its panel: it keeps SKY_STEP and scrolls.
const SKY_FIT_MIN = 56
const SKY_FIT_MAX = 110
const SKY_Y: Record<EmotionLevel, number> = {
  5: 68,
  4: 112,
  3: 158,
  2: 204,
  1: 246,
}

export interface SkyStation extends MapStation {
  section: number
  x: number
  y: number
}

export interface SkyCurve {
  key: string
  d: string
  /** Touches a day that has not come yet: drawn dotted. */
  future: boolean
  /** Indexes into `stations`; null for a day to come. */
  from: number | null
  to: number | null
}

/** `fitWidth`: the room the sky has; a chặng that fits at SKY_FIT_MIN or more per day spreads over it. */
export function layoutSky(sections: readonly MapSection[], fitWidth?: number) {
  const slots = (section: MapSection) =>
    Math.max(
      SKY_MIN_SECTION_DAYS,
      section.days.length + (section.futureDays ?? 0),
    )
  const fixed = 2 * SKY_SIDE + (sections.length - 1) * SKY_SECTION_GAP
  const fit = fitWidth
    ? (fitWidth - fixed) / sections.reduce((sum, item) => sum + slots(item), 0)
    : 0
  const step = fit >= SKY_FIT_MIN ? Math.min(fit, SKY_FIT_MAX) : SKY_STEP
  const zones: { key: string; label: string; x: number; width: number }[] = []
  const stations: SkyStation[] = []
  const future: { key: string; dayNumber: number; x: number; y: number }[] = []
  const trail: { x: number; y: number; station: number | null }[] = []
  let left = SKY_SIDE
  sections.forEach((section, sectionIndex) => {
    const width = slots(section) * step
    zones.push({ key: section.key, label: section.label, x: left, width })
    section.days.forEach((day, index) => {
      const station = {
        day,
        dayNumber: section.firstDay + index,
        chapterNumber: section.chapterNumber,
        section: sectionIndex,
        x: left + (index + 0.5) * step,
        y: day.emotionLevel === null ? Number.NaN : SKY_Y[day.emotionLevel],
      }
      trail.push({ x: station.x, y: station.y, station: stations.length })
      stations.push(station)
    })
    for (let index = 0; index < (section.futureDays ?? 0); index += 1) {
      const slot = section.days.length + index
      const item = {
        key: `${section.key}-${slot}`,
        dayNumber: section.firstDay + slot,
        x: left + (slot + 0.5) * step,
        y: SKY_Y[3],
      }
      future.push(item)
      trail.push({ x: item.x, y: item.y, station: null })
    }
    left += width + SKY_SECTION_GAP
  })

  // A day without a mood sits on the line between its recorded neighbours of the same section;
  // with none, on the middle line.
  const known = stations.filter((station) => !Number.isNaN(station.y))
  for (const station of stations) {
    if (!Number.isNaN(station.y)) continue
    const before = known.findLast(
      (item) => item.section === station.section && item.x < station.x,
    )
    const after = known.find(
      (item) => item.section === station.section && item.x > station.x,
    )
    station.y =
      before && after
        ? before.y +
          ((after.y - before.y) * (station.x - before.x)) / (after.x - before.x)
        : ((before ?? after)?.y ?? SKY_Y[3])
  }
  for (const point of trail)
    if (point.station !== null) point.y = stations[point.station].y

  const curves: SkyCurve[] = trail.slice(1).map((to, index) => {
    const from = trail[index]
    const middle = (from.x + to.x) / 2
    return {
      key: `${index}`,
      d: `M ${from.x} ${from.y} C ${middle} ${from.y}, ${middle} ${to.y}, ${to.x} ${to.y}`,
      future: from.station === null || to.station === null,
      from: from.station,
      to: to.station,
    }
  })

  return {
    width: left - SKY_SECTION_GAP + SKY_SIDE,
    height: SKY_HEIGHT,
    zones,
    stations,
    future,
    curves,
  }
}
