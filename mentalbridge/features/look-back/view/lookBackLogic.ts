import {
  FEELING_LABELS,
  INSTRUMENT_LABELS,
  LEVEL_LABELS,
  type BaselineReading,
  type ChangedAspect,
  type ChapterData,
  type ChapterDayEntry,
  type FeelingOption,
  type HelpfulActivityEntry,
  type LookBackPayload,
  type NextStepAction,
  type ScreeningInstrument,
  type ScreeningLevel,
} from './look-back-view-model'
import type { MapSection } from './journey-map-layout'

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
