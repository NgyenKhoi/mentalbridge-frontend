// Native port of the web look-back view layer: mentalbridge/features/look-back/view/{look-back-view-model,
// lookBackLogic,look-back-view-adapter,day-detail,journey-map-layout}.ts and look-back-{copy,insight}.ts. Keep in sync.
import type { Emotion, EmotionCheckIn } from '@/emotion/emotion-contract'
import {
  emotionPresentation,
  influenceFactors,
} from '@/emotion/emotion-presentation'
import type { CompanionChapter } from '@/mam/core/companion-contract'
import type { ReassessmentSelfReport } from '@/reassessment/reassessment-contract'
import type { ActionOccurrence } from '@/support-plan/support-plan-action-contract'

import type {
  ChapterDay,
  LookBackChapter,
} from './look-back-chapters.generated'
import type { LookBack, LookBackNextStep } from './look-back-model.generated'

// ---- model -------------------------------------------------------------------------------------------------

export type ScreeningInstrument = 'PHQ9' | 'GAD7'
export type ScreeningLevel =
  'MINIMAL' | 'MILD' | 'MODERATE' | 'MODERATELY_SEVERE' | 'SEVERE'
export type ScreeningDirection = 'DECREASED' | 'INCREASED' | 'UNCHANGED'
export type FeelingOption =
  'BETTER' | 'ABOUT_THE_SAME' | 'MORE_DIFFICULT' | 'UNSURE'
export type ChangedAspect =
  | 'UNDERSTAND_SELF'
  | 'CALM_FASTER'
  | 'DAILY_EASIER'
  | 'LESS_SELF_BLAME'
  | 'KNOW_NEXT_STEP'
  | 'NOTHING_YET'
export type EmotionLevel = 1 | 2 | 3 | 4 | 5
export type ConnectionChoice = 'YES' | 'NOT_YET' | 'PREFER_NOT_SAY'

export interface BaselineReading {
  instrument: ScreeningInstrument
  level: ScreeningLevel
  score: number
}
export interface ChapterDayEntry {
  localDate: string
  emotionLevel: EmotionLevel | null
  /** From the chặng's own window: undefined while it loads, null when it could not be read. */
  journalEntries?: number | null
  supportCompleted?: number | null
  talks?: readonly { id: string; title: string | null }[] | null
}
export interface ChapterScreeningEntry {
  instrument: ScreeningInstrument
  previous: { level: ScreeningLevel; score: number }
  current: { level: ScreeningLevel; score: number }
  direction: ScreeningDirection
}
export interface HelpfulActivityEntry {
  title: string
  helpfulness: 'VERY_HELPFUL' | 'HELPFUL'
  reflection: string
}
export interface ChapterData {
  number: number
  startLocalDate: string
  endLocalDate: string
  closed: boolean
  days: ChapterDayEntry[]
  weekMood?: { first: string; second: string } | undefined
  checkInDays?: number | undefined
  screening: ChapterScreeningEntry[]
  feeling: FeelingOption | null
  changedAspects: ChangedAspect[]
  helpfulContext?: string | undefined
  difficultContext?: string | undefined
  helpfulActivities?: HelpfulActivityEntry[]
  insight?: string | undefined
  support?: { completed: number; skipped: number } | undefined
  connected?: ConnectionChoice | null
  conversations?: readonly { title: string; localDate: string }[] | undefined
}
export interface RunningChapterData {
  number: number
  startLocalDate: string
  currentDay: number
  lengthDays: number
  supportCompleted: number | null
  days?: ChapterDayEntry[]
  paused?: boolean
}
export interface ReviewDueChapter {
  chapterNumber: number
  startLocalDate: string
  endLocalDate: string
  /** Answers already saved for this chặng (prefill); null before the close step. */
  saved: {
    feeling: FeelingOption
    changedAspects: ChangedAspect[]
    helpfulContext?: string | undefined
    difficultContext?: string | undefined
  } | null
}
export interface LookBackPayload {
  reviewDue: ReviewDueChapter | null
  pendingChoice: { chapterNumber: number } | null
  baseline: BaselineReading[]
  chapters: ChapterData[]
  running: RunningChapterData | null
  nextStep: LookBackNextStep
  professionalPointer: boolean
  partial: boolean
}

export const FEELING_LABELS: Record<FeelingOption, string> = {
  BETTER: 'Dễ chịu hơn trước',
  ABOUT_THE_SAME: 'Gần như không thay đổi',
  MORE_DIFFICULT: 'Khó khăn hơn trước',
  UNSURE: 'Tôi chưa chắc',
}
export const CHANGED_ASPECT_LABELS: Record<ChangedAspect, string> = {
  UNDERSTAND_SELF: 'Hiểu mình hơn',
  CALM_FASTER: 'Bình tĩnh lại nhanh hơn',
  DAILY_EASIER: 'Việc hằng ngày dễ hơn',
  LESS_SELF_BLAME: 'Bớt tự trách mình',
  KNOW_NEXT_STEP: 'Biết bước tiếp theo',
  NOTHING_YET: 'Chưa thấy gì',
}
export const CHANGED_ASPECT_ORDER = Object.keys(
  CHANGED_ASPECT_LABELS,
) as ChangedAspect[]
export const FEELING_ORDER = Object.keys(FEELING_LABELS) as FeelingOption[]
export const LEVEL_LABELS: Record<ScreeningLevel, string> = {
  MINIMAL: 'Tối thiểu',
  MILD: 'Nhẹ',
  MODERATE: 'Trung bình',
  MODERATELY_SEVERE: 'Khá nặng',
  SEVERE: 'Nặng',
}
export const INSTRUMENT_LABELS: Record<ScreeningInstrument, string> = {
  PHQ9: 'PHQ-9',
  GAD7: 'GAD-7',
}
export const CONNECTION_OPTIONS: readonly {
  id: ConnectionChoice
  label: string
}[] = [
  { id: 'YES', label: 'Rồi' },
  { id: 'NOT_YET', label: 'Chưa' },
  { id: 'PREFER_NOT_SAY', label: 'Không muốn nói' },
]

// ---- copy --------------------------------------------------------------------------------------------------

const LEVEL_KEYS: readonly Emotion[] = [
  'VERY_LOW',
  'LOW',
  'OKAY',
  'GOOD',
  'GREAT',
]
export function moodLabel(level: number) {
  const key = LEVEL_KEYS[Math.min(5, Math.max(1, Math.round(level))) - 1]!
  return { key, label: emotionPresentation[key].label }
}
export const dayMonth = (localDate: string) =>
  `${localDate.slice(8, 10)}/${localDate.slice(5, 7)}`
const WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]
export const weekdayOf = (localDate: string) =>
  WEEKDAYS[new Date(`${localDate}T00:00:00Z`).getUTCDay()]!
export const fullDate = (localDate: string) =>
  `${localDate.slice(8, 10)}/${localDate.slice(5, 7)}/${localDate.slice(0, 4)}`

// ---- insight (look-back-insight.ts) ------------------------------------------------------------------------

const MIN_DAYS = 3
const MIN_GAP = 0.5
type Insight = Readonly<{
  kind: 'PLAN' | 'JOURNAL'
  withDays: number
  withoutDays: number
  withMood: string
  withoutMood: string
}>
const mean = (levels: readonly number[]) =>
  levels.reduce((sum, level) => sum + level, 0) / levels.length

function compare(
  days: LookBack['days'],
  active: (day: LookBack['days'][number]) => boolean | null,
  kind: Insight['kind'],
): Insight | null {
  const yes: number[] = []
  const no: number[] = []
  for (const day of days) {
    const flag = active(day)
    // Unknown source or no check-in: the day says nothing about this comparison.
    if (day.emotionLevel === null || flag === null) continue
    ;(flag ? yes : no).push(day.emotionLevel)
  }
  if (yes.length < MIN_DAYS || no.length < MIN_DAYS) return null
  const withMean = mean(yes)
  const withoutMean = mean(no)
  // Only the positive direction: a lower mood on activity days is people acting on hard days.
  if (withMean - withoutMean < MIN_GAP) return null
  const withMood = moodLabel(withMean).label.toLowerCase()
  const withoutMood = moodLabel(withoutMean).label.toLowerCase()
  if (withMood === withoutMood) return null
  return {
    kind,
    withDays: yes.length,
    withoutDays: no.length,
    withMood,
    withoutMood,
  }
}

export function insightSentence(days: LookBack['days']) {
  const insight =
    compare(
      days,
      (day) =>
        day.supportCompleted === null ? null : day.supportCompleted > 0,
      'PLAN',
    ) ??
    compare(
      days,
      (day) => (day.journalEntries === null ? null : day.journalEntries > 0),
      'JOURNAL',
    )
  if (!insight) return undefined
  const verb =
    insight.kind === 'PLAN'
      ? 'bạn làm ít nhất một việc trong kế hoạch'
      : 'bạn viết nhật ký'
  return `${insight.withDays} ngày ${verb}, cảm xúc bạn ghi thường ở mức ${insight.withMood}. ${insight.withoutDays} ngày không làm: ${insight.withoutMood}.`
}

// ---- adapter (look-back-view-adapter.ts) -------------------------------------------------------------------

const DAY_MS = 86_400_000
const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10)

const clampLevel = (level: number) =>
  Math.min(5, Math.max(1, Math.round(level))) as EmotionLevel

/** Average mood of days 1-7 against 8-14; null when a half has fewer than two check-ins. */
function moodHalves(days: readonly ChapterDay[] | null) {
  if (!days) return null
  const levelsOf = (from: number, to: number) =>
    days
      .slice(from, to)
      .flatMap((day) => (day.emotionLevel === null ? [] : [day.emotionLevel]))
  const first = levelsOf(0, 7)
  const second = levelsOf(7, 14)
  return first.length < 2 || second.length < 2
    ? null
    : { first: mean(first), second: mean(second) }
}

/** `window` fills in what a day held beside its mood: undefined while it loads, null when it could not be read. */
function toDays(
  days: readonly ChapterDay[] | null,
  window: LookBack | null | undefined,
): ChapterDayEntry[] {
  return (days ?? []).map((day) => {
    const facts =
      window === undefined
        ? {}
        : (() => {
            const found = window?.days.find(
              (item) => item.localDate === day.localDate,
            )
            return {
              journalEntries: found?.journalEntries ?? null,
              supportCompleted: found?.supportCompleted ?? null,
              talks: found
                ? (window?.conversations?.filter(
                    (item) => item.localDate === day.localDate,
                  ) ?? null)
                : null,
            }
          })()
    return {
      localDate: day.localDate,
      ...facts,
      emotionLevel:
        day.emotionLevel === null ? null : clampLevel(day.emotionLevel),
    }
  })
}

const plain = (level: number) => moodLabel(level).label.toLowerCase()

/**
 * The PLAN companion chapter that belongs to a closed chặng (matched by date range, as on the web).
 * shortcut: matches by date range, upgrade if Care ever exposes the cycle start on the summary.
 */
export function companionChapterFor(
  chapters: readonly CompanionChapter[],
  start: string,
  end: string,
) {
  const from = shiftDate(start, -7)
  return chapters
    .filter(
      (item) =>
        item.kind !== 'STRESS' &&
        item.startedOn >= from &&
        item.startedOn <= end,
    )
    .sort((a, b) => b.startedOn.localeCompare(a.startedOn))[0]
}

function chapterView(
  chapter: LookBackChapter,
  companion: CompanionChapter | undefined,
  titles: ReadonlyMap<string, string>,
  window: LookBack | null | undefined,
): ChapterData {
  const halves = moodHalves(chapter.days)
  return {
    number: chapter.number,
    startLocalDate: chapter.startLocalDate,
    endLocalDate: chapter.endLocalDate,
    closed: true,
    days: toDays(chapter.days, window),
    weekMood: halves
      ? { first: plain(halves.first), second: plain(halves.second) }
      : undefined,
    checkInDays: chapter.checkInDays ?? undefined,
    // Only bands with something to compare: a first screening has no "before".
    screening: chapter.screening.flatMap((item) =>
      item.previous && item.direction !== 'INSUFFICIENT_DATA'
        ? [
            {
              instrument: item.instrument,
              previous: {
                level: item.previous.level,
                score: item.previous.score,
              },
              current: { level: item.current.level, score: item.current.score },
              direction: item.direction,
            },
          ]
        : [],
    ),
    feeling: chapter.selfReport?.experience ?? null,
    changedAspects: [...(companion?.changes ?? [])] as ChangedAspect[],
    helpfulContext: chapter.selfReport?.helpfulContext ?? undefined,
    difficultContext: chapter.selfReport?.difficultContext ?? undefined,
    helpfulActivities: chapter.reflections.map((item) => ({
      title:
        (item.resourceId && titles.get(item.resourceId)) ||
        'Một hoạt động trong kế hoạch',
      helpfulness: item.helpfulness,
      reflection: item.reflection ?? '',
    })),
    insight: window ? insightSentence(window.days) : undefined,
    support:
      chapter.support.completed !== null && chapter.support.skipped !== null
        ? {
            completed: chapter.support.completed,
            skipped: chapter.support.skipped,
          }
        : undefined,
    connected: (companion?.connected as ConnectionChoice | undefined) ?? null,
    conversations: window?.conversations?.map((item) => ({
      title: item.title ?? 'Cuộc trò chuyện với Mầm',
      localDate: item.localDate,
    })),
  }
}

export type LookBackViewSources = Readonly<{
  lookBack: LookBack
  /** null while the companion state is unknown (no consent or not loaded). */
  companion: readonly CompanionChapter[] | null
  titles: ReadonlyMap<string, string>
  /** Window data per closed chặng number, loaded when its tab or one of its days opens; null when that failed. */
  windows: ReadonlyMap<number, LookBack | null>
  report: ReassessmentSelfReport | null
}>

export function toLookBackView({
  lookBack,
  companion,
  titles,
  windows,
  report,
}: LookBackViewSources): LookBackPayload {
  const journey = lookBack.journey
  const companionChapters = companion ?? []
  const chapters =
    journey?.chapters.map((chapter) =>
      chapterView(
        chapter,
        companionChapterFor(
          companionChapters,
          chapter.startLocalDate,
          chapter.endLocalDate,
        ),
        titles,
        windows.get(chapter.number),
      ),
    ) ?? []
  const running = journey?.running ?? null
  const due = running?.state === 'REVIEW_DUE' ? running : null
  const dueCompanion = due
    ? companionChapters.find(
        (item) =>
          item.kind !== 'STRESS' && item.startedOn === due.startLocalDate,
      )
    : undefined
  const dueReport =
    due && report && report.authoredAt.slice(0, 10) >= due.startLocalDate
      ? report
      : null
  return {
    reviewDue: due
      ? {
          chapterNumber: due.number,
          startLocalDate: due.startLocalDate,
          endLocalDate: shiftDate(due.startLocalDate, due.lengthDays - 1),
          saved: dueReport
            ? {
                feeling: dueReport.currentExperience,
                changedAspects: [
                  ...(dueCompanion?.changes ?? []),
                ] as ChangedAspect[],
                helpfulContext: dueReport.helpfulContext ?? undefined,
                difficultContext: dueReport.difficultContext ?? undefined,
              }
            : null,
        }
      : null,
    pendingChoice:
      journey?.closedAwaitingChoice && chapters.length > 0
        ? { chapterNumber: chapters[chapters.length - 1]!.number }
        : null,
    baseline: [...(journey?.baseline ?? [])],
    chapters,
    running: running
      ? {
          number: running.number,
          startLocalDate: running.startLocalDate,
          currentDay: running.currentDay,
          lengthDays: running.lengthDays,
          supportCompleted: running.supportCompleted,
          days: toDays(running.days, lookBack),
          paused: running.state === 'PAUSED',
        }
      : null,
    nextStep: lookBack.nextStep,
    professionalPointer: lookBack.professionalPointer,
    partial: lookBack.partial,
  }
}

// ---- logic (lookBackLogic.ts) ------------------------------------------------------------------------------

export interface MapSection {
  key: string
  label: string
  chapterNumber: number
  /** The first day's number inside its chặng. */
  firstDay: number
  days: ChapterDayEntry[]
  /** Days of a running chặng that have not come yet. */
  futureDays?: number
}

export function formatShortDate(isoDate: string) {
  const parts = isoDate.split('-')
  return parts.length === 3
    ? `${Number(parts[2])}/${Number(parts[1])}`
    : isoDate
}
export function formatPaddedDate(isoDate: string) {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate
}
export function formatChapterDateRange(startIso: string, endIso: string) {
  const [, sm, sd] = startIso.split('-').map(Number)
  const [, em, ed] = endIso.split('-').map(Number)
  return sm === em ? `${sd}–${ed}/${em}` : `${sd}/${sm}–${ed}/${em}`
}
export const hasClosedChapters = (data: LookBackPayload) =>
  data.chapters.some((chapter) => chapter.closed)
export const isSparseChapter = (days: ChapterDayEntry[]) =>
  days.filter((day) => day.emotionLevel !== null).length < 5

/** One section per chặng: the whole road since the first one, the running one up to today. */
export function buildOverviewSections(data: LookBackPayload): MapSection[] {
  const sections: MapSection[] = data.chapters.map((chapter) => ({
    key: `chapter-${chapter.number}`,
    label: `Chặng ${chapter.number} (${formatChapterDateRange(chapter.startLocalDate, chapter.endLocalDate)})`,
    chapterNumber: chapter.number,
    firstDay: 1,
    days: chapter.days,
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
    const startDate = weekDays[0]?.localDate
    const endDate = startDate
      ? new Date(`${startDate}T00:00:00Z`)
      : null
    if (endDate) {
      endDate.setUTCDate(endDate.getUTCDate() + weekDays.length + futureDays - 1)
    }
    return {
    key: `week-${index}`,
    label: [
      `Tuần ${index}`,
      weekDays.length > 0 &&
        ` (${formatPaddedDate(weekDays[0]!.localDate)} - ${formatPaddedDate(endDate?.toISOString().slice(0, 10) ?? weekDays[weekDays.length - 1]!.localDate)})`,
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
  const seen = new Set<string>()
  const prioritized = chapters
    .flatMap((chapter) => chapter.helpfulActivities ?? [])
    .sort(
      (a, b) =>
        (a.helpfulness === 'VERY_HELPFUL' ? 0 : 1) -
        (b.helpfulness === 'VERY_HELPFUL' ? 0 : 1),
    )
  for (const item of prioritized) {
    if (seen.has(item.title)) continue
    seen.add(item.title)
    collected.push(item)
    if (collected.length >= limit) break
  }
  return collected
}

export function getOverviewScreeningRows(
  baseline: BaselineReading[],
  chapters: ChapterData[],
) {
  return baseline.map((base) => {
    let latestLevel: ScreeningLevel = base.level
    let latestScore: number = base.score
    for (const chapter of chapters) {
      const match = chapter.screening.find(
        (item) => item.instrument === base.instrument,
      )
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

/** A calm side-by-side line ONLY when the user's feeling and a screening scale move in opposite directions. */
export function getChapterComparison(chapter: ChapterData): string | null {
  if (!chapter.feeling || chapter.screening.length === 0) return null
  const feelingLabel = FEELING_LABELS[chapter.feeling]
  if (chapter.feeling === 'BETTER') {
    const up = chapter.screening.find((s) => s.direction === 'INCREASED')
    if (up)
      return `Bạn thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[up.instrument]} thì nhích lên. Cả hai đều đáng để ý.`
  }
  if (chapter.feeling === 'MORE_DIFFICULT') {
    const down = chapter.screening.find((s) => s.direction === 'DECREASED')
    if (down)
      return `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[down.instrument]} thì dịu xuống một chút. Cả hai đều đáng để ý.`
  }
  if (chapter.feeling === 'ABOUT_THE_SAME') {
    const shifted = chapter.screening.find((s) => s.direction !== 'UNCHANGED')
    if (shifted)
      return `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[shifted.instrument]} có ${shifted.direction === 'INCREASED' ? 'nhích lên' : 'dịu xuống'}. Cả hai đều đáng để ý.`
  }
  return null
}

export const NEXT_STEP: Record<
  LookBackNextStep,
  Readonly<{ title: string; description: string; buttonLabel: string }>
> = {
  PLAN: {
    title: 'Nhịp tiếp theo cho bạn',
    description:
      'Xem lại các hoạt động nhỏ đang phù hợp hoặc điều chỉnh nhịp cho chặng này.',
    buttonLabel: 'Xem kế hoạch chặng này',
  },
  SUPPORT: {
    title: 'Cân bằng lại cùng sự hỗ trợ phù hợp',
    description:
      'Xem lại hướng hỗ trợ của bạn; ở đó có cả lối tới chuyên gia khi cần.',
    buttonLabel: 'Xem hướng hỗ trợ',
  },
  CHECK_IN: {
    title: 'Ghi lại cảm xúc hôm nay',
    description:
      'Một chấm nhỏ cho ngày hôm nay để giữ mạch nhìn lại đều đặn theo nhịp của bạn.',
    buttonLabel: 'Ghi cảm xúc hôm nay',
  },
}

export function toggleChangedAspect(
  current: ChangedAspect[],
  toggled: ChangedAspect,
): ChangedAspect[] {
  if (toggled === 'NOTHING_YET')
    return current.includes('NOTHING_YET') ? [] : ['NOTHING_YET']
  const without = current.filter((item) => item !== 'NOTHING_YET')
  if (without.includes(toggled)) return without.filter((i) => i !== toggled)
  return without.length >= 2 ? without : [...without, toggled]
}

export function isAspectDimmed(
  selected: ChangedAspect[],
  candidate: ChangedAspect,
) {
  if (candidate === 'NOTHING_YET' || selected.includes(candidate)) return false
  return selected.filter((item) => item !== 'NOTHING_YET').length >= 2
}

// ---- journey map layout (journey-map-layout.ts, in dp for a phone) -----------------------------------------

export interface MapStation {
  day: ChapterDayEntry
  dayNumber: number
  chapterNumber: number
  section: number
  x: number
  y: number
}
/** Two neighbouring days never sit closer than a 48 dp touch target. */
export const DAY_STEP = 52
export const STAGE_HEIGHT = 300
const SIDE = 12
const SECTION_GAP = 16
// A one-day section still has room for its label.
const MIN_SECTION_DAYS = 3
const yOf = (level: number) => 78 + ((5 - level) / 4) * 150
export const LEVEL_LINES = [5, 4, 3, 2, 1].map(yOf)

export function layoutJourneyMap(
  sections: readonly MapSection[],
  minWidth: number,
) {
  const slots = (section: MapSection) =>
    Math.max(MIN_SECTION_DAYS, section.days.length + (section.futureDays ?? 0))
  const natural =
    2 * SIDE +
    (sections.length - 1) * SECTION_GAP +
    sections.reduce((sum, section) => sum + slots(section), 0) * DAY_STEP
  // Few days: widen the steps instead of leaving the right side of the map empty.
  const step =
    natural >= minWidth
      ? DAY_STEP
      : DAY_STEP * ((minWidth - 2 * SIDE) / (natural - 2 * SIDE))
  const zones: { key: string; label: string; x: number; width: number }[] = []
  const stations: MapStation[] = []
  const future: { key: string; dayNumber: number; x: number; y: number }[] = []
  let left = SIDE
  sections.forEach((section, sectionIndex) => {
    const width = slots(section) * step
    zones.push({ key: section.key, label: section.label, x: left, width })
    section.days.forEach((day, index) =>
      stations.push({
        day,
        dayNumber: section.firstDay + index,
        chapterNumber: section.chapterNumber,
        section: sectionIndex,
        x: left + (index + 0.5) * step,
        y: day.emotionLevel === null ? Number.NaN : yOf(day.emotionLevel),
      }),
    )
    for (let index = 0; index < (section.futureDays ?? 0); index += 1) {
      const slot = section.days.length + index
      future.push({
        key: `${section.key}-${slot}`,
        dayNumber: section.firstDay + slot,
        x: left + (slot + 0.5) * step,
        y: yOf(3),
      })
    }
    left += width + SECTION_GAP
  })
  // A day without a mood sits on the line between its recorded neighbours.
  const known = stations.filter((station) => !Number.isNaN(station.y))
  for (const station of stations) {
    if (!Number.isNaN(station.y)) continue
    const before = known.findLast((item) => item.x < station.x)
    const after = known.find((item) => item.x > station.x)
    station.y =
      before && after
        ? before.y +
          ((after.y - before.y) * (station.x - before.x)) / (after.x - before.x)
        : ((before ?? after)?.y ?? yOf(3))
  }
  return { width: left - SECTION_GAP + SIDE, zones, stations, future }
}

/** One smooth line through every station, flat at each of them so the ups and downs read clearly. */
export function roadPath(points: readonly { x: number; y: number }[]) {
  return points
    .map((point, index) => {
      if (index === 0) return `M ${point.x} ${point.y}`
      const previous = points[index - 1]!
      const middle = (previous.x + point.x) / 2
      return `C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`
    })
    .join(' ')
}

// ---- day detail (day-detail.ts) ----------------------------------------------------------------------------

export type DayActivityState = 'COMPLETED' | 'SKIPPED' | 'MISSED' | 'SCHEDULED'
export type DayActivity = Readonly<{
  id: string
  title: string
  time: string
  state: DayActivityState
  helpfulness: NonNullable<ActionOccurrence['helpfulness']> | null
  reflection: string | null
}>
export type DayTimelineItem = Readonly<{
  key: string
  time: string | null
  kind: 'mood' | 'activity' | 'talk' | 'journal'
  title: string
  detail?: string | undefined
}>

export const activityStateLabel: Record<DayActivityState, string> = {
  COMPLETED: 'Đã làm',
  SKIPPED: 'Đã bỏ qua',
  MISSED: 'Chưa làm',
  SCHEDULED: 'Đã lên lịch',
}
export const helpfulnessCopy: Record<
  NonNullable<ActionOccurrence['helpfulness']>,
  string
> = {
  NOT_HELPFUL: 'Chưa giúp ích',
  A_LITTLE_HELPFUL: 'Giúp ích một chút',
  HELPFUL: 'Giúp ích',
  VERY_HELPFUL: 'Rất giúp ích',
}
const factorLabel = Object.fromEntries(
  influenceFactors.map((option) => [option.value, option.label]),
)
export const factorsOf = (checkIn: EmotionCheckIn) =>
  checkIn.factors.map((factor) => factorLabel[factor] ?? factor)

/** Local wall clock (24 h) of an instant in the viewer's zone. */
export const clockOf = (iso: string) => {
  const date = new Date(iso)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** The plan's activities of one day the user can see: hidden and cancelled ones stay out. */
export function activitiesOf(
  occurrences: readonly ActionOccurrence[],
  localDate: string,
  titles: ReadonlyMap<string, string>,
): DayActivity[] {
  return occurrences
    .filter(
      (item) =>
        item.localDate === localDate &&
        !item.hidden &&
        item.displayState !== 'CANCELLED',
    )
    .map((item) => {
      const state = (
        item.displayState === 'OVERDUE' ? 'MISSED' : item.displayState
      ) as DayActivityState
      const acted = state === 'COMPLETED' || state === 'SKIPPED'
      return {
        id: item.occurrenceId,
        title: titles.get(item.actionId) ?? 'Việc trong kế hoạch',
        time: clockOf((acted && item.outcomeRecordedAt) || item.scheduledAt),
        state,
        helpfulness: item.helpfulness ?? null,
        reflection: item.reflection ?? null,
      }
    })
    .sort((left, right) => left.time.localeCompare(right.time))
}

export function timelineOf({
  checkIn,
  activities,
  talks,
  journalEntries,
  moodText,
}: Readonly<{
  checkIn: EmotionCheckIn | null
  activities: readonly DayActivity[]
  talks: readonly Readonly<{ id: string; title: string | null }>[]
  journalEntries: number | null
  moodText: string | null
}>): DayTimelineItem[] {
  const items: DayTimelineItem[] = []
  if (moodText)
    items.push({
      key: 'mood',
      time: checkIn ? clockOf(checkIn.recordedAt) : null,
      kind: 'mood',
      title: moodText,
      detail: checkIn ? factorsOf(checkIn).join(' · ') || undefined : undefined,
    })
  for (const activity of activities)
    items.push({
      key: `activity-${activity.id}`,
      time: activity.time,
      kind: 'activity',
      title: activity.title,
      detail: activityStateLabel[activity.state],
    })
  for (const talk of talks)
    items.push({
      key: `talk-${talk.id}`,
      time: null,
      kind: 'talk',
      title: talk.title ?? 'Một cuộc trò chuyện',
    })
  if ((journalEntries ?? 0) > 0)
    items.push({
      key: 'journal',
      time: null,
      kind: 'journal',
      title:
        journalEntries === 1
          ? 'Viết một bài nhật ký'
          : `Viết ${journalEntries} bài nhật ký`,
    })
  // Timed moments first in clock order; the day-only ones keep their place after them.
  return [
    ...items
      .filter((item) => item.time !== null)
      .sort((left, right) => left.time!.localeCompare(right.time!)),
    ...items.filter((item) => item.time === null),
  ]
}

/** How a day compares with the last recorded one before it. */
export function compareText(days: readonly ChapterDayEntry[], index: number) {
  const level = days[index]!.emotionLevel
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
