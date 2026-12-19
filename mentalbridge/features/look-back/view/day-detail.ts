import type { ActionOccurrence } from '@/features/support-plan/api/support-plan-contract'
import type { EmotionCheckIn } from '@/lib/emotion-check-in/contract'
import { emotionInfluenceOptions } from '@/lib/emotion-check-in/presentation'

export type DayActivityState = 'COMPLETED' | 'SKIPPED' | 'MISSED' | 'SCHEDULED'

export type DayActivity = Readonly<{
  id: string
  title: string
  /** HH:mm the user acted (done/skipped), else the planned time. */
  time: string
  state: DayActivityState
  helpfulness: NonNullable<ActionOccurrence['helpfulness']> | null
  reflection: string | null
}>

export type DayTimelineItem = Readonly<{
  key: string
  /** null: the source keeps the day, not the time (conversations, journal). */
  time: string | null
  kind: 'mood' | 'activity' | 'talk' | 'journal'
  title: string
  detail?: string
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
  emotionInfluenceOptions.map((option) => [option.value, option.label]),
)

export const factorsOf = (checkIn: EmotionCheckIn) =>
  checkIn.factors.map((factor) => factorLabel[factor] ?? factor)

/** Local wall clock of an instant in the viewer's zone. */
export const clockOf = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))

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
  talks: ReadonlyArray<Readonly<{ id: string; title: string | null }>>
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
