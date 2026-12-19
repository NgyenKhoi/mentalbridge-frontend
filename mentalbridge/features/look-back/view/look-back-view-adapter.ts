import type { ReassessmentSelfReport } from '@/features/assessment/api/care-contract'
import { moodHalves } from '@/features/chapter-report/chapter-report-model'
import type { CompanionChapter } from '@/lib/companion-state/contract'

import type { ChapterDay, LookBackChapter } from '../look-back-chapters'
import { moodLabel } from '../look-back-copy'
import { insightSentence, lookBackInsight } from '../look-back-insight'
import type { LookBack } from '../look-back-model'
import type {
  ChapterData,
  ChapterDayEntry,
  EmotionLevel,
  LookBackPayload,
} from './look-back-view-model'

const DAY_MS = 86_400_000
const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10)

/** `window` fills in what a day held beside its mood: undefined while it loads, null when it could not be read. */
const toDays = (
  days: readonly ChapterDay[] | null,
  window: LookBack | null | undefined,
): ChapterDayEntry[] =>
  (days ?? []).map((day) => ({
    localDate: day.localDate,
    ...dayFacts(day.localDate, window),
    emotionLevel:
      day.emotionLevel === null
        ? null
        : (Math.min(
            5,
            Math.max(1, Math.round(day.emotionLevel)),
          ) as EmotionLevel),
  }))

function dayFacts(
  localDate: string,
  window: LookBack | null | undefined,
): Pick<ChapterDayEntry, 'journalEntries' | 'supportCompleted' | 'talks'> {
  if (window === undefined) return {}
  const day = window?.days.find((item) => item.localDate === localDate)
  return {
    journalEntries: day?.journalEntries ?? null,
    supportCompleted: day?.supportCompleted ?? null,
    talks: day
      ? (window?.conversations?.filter(
          (item) => item.localDate === localDate,
        ) ?? null)
      : null,
  }
}

const plain = (level: number) => moodLabel(level).label.toLowerCase()

/**
 * The PLAN companion chapter that belongs to a closed chặng. The close step keys it by the cycle's start, while a
 * closed chặng's dates come from its summary window, which can sit a few days later.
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
  const insight = window ? lookBackInsight(window.days) : null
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
    changedAspects: [...(companion?.changes ?? [])],
    helpfulContext: chapter.selfReport?.helpfulContext ?? undefined,
    difficultContext: chapter.selfReport?.difficultContext ?? undefined,
    helpfulActivities: chapter.reflections.map((item) => ({
      title:
        (item.resourceId && titles.get(item.resourceId)) ||
        'Một hoạt động trong kế hoạch',
      helpfulness: item.helpfulness,
      reflection: item.reflection ?? '',
    })),
    insight: insight ? insightSentence(insight) : undefined,
    support:
      chapter.support.completed !== null && chapter.support.skipped !== null
        ? {
            completed: chapter.support.completed,
            skipped: chapter.support.skipped,
          }
        : undefined,
    connected: companion?.connected ?? null,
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
  /** The latest Care self-report, used when it was written during the running chặng. */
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
          retakeDone: journey?.retakeReviewPending === true,
          startLocalDate: due.startLocalDate,
          endLocalDate: shiftDate(due.startLocalDate, due.lengthDays - 1),
          saved: dueReport
            ? {
                feeling: dueReport.currentExperience,
                changedAspects: [...(dueCompanion?.changes ?? [])],
                helpfulContext: dueReport.helpfulContext ?? undefined,
                difficultContext: dueReport.difficultContext ?? undefined,
              }
            : null,
        }
      : null,
    pendingChoice:
      journey?.closedAwaitingChoice && chapters.length > 0
        ? { chapterNumber: chapters[chapters.length - 1].number }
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
