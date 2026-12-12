// Ported from mentalbridge/features/support-plan/workspace/workspace-model.ts (planTimezone, localDateIn,
// joinOccurrences, todayRows, rowCapability.complete) and workspace-links.ts (actionDestination); keep in sync.
// What Mầm assist needs of the support plan: today's open work, where each activity lives, and whether the plan
// itself may mark it done. Destinations are the mobile routes the plan screen already uses.
import type { Href } from 'expo-router'

import { isSupportedJournalAction } from '@/support-plan/journal-plan-context'
import type {
  ActionOccurrence,
  CanonicalSupportPlan,
} from '@/support-plan/support-plan-action-contract'

export type PlanAction =
  CanonicalSupportPlan['focuses'][number]['actions'][number]

export type PlannedOccurrence = Readonly<{
  occurrence: ActionOccurrence
  action: PlanAction
}>

const FALLBACK_TIMEZONE = 'Asia/Ho_Chi_Minh'

const validTimezone = (value: unknown): value is string => {
  if (typeof value !== 'string' || value === '') return false
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const planActions = (plan: CanonicalSupportPlan) =>
  plan.focuses.flatMap((focus) => focus.actions)

/** The plan's own zone: its cycle's, else its first live schedule's, else Vietnam. */
export function planTimezone(plan: CanonicalSupportPlan) {
  const cycle = (plan.cycle as { timezone?: unknown } | null | undefined)
    ?.timezone
  const candidates = [
    cycle,
    ...planActions(plan)
      .flatMap((action) => action.schedules)
      .filter((schedule) => schedule.status !== 'ENDED')
      .map((schedule) => schedule.timezone),
  ]
  return candidates.find(validTimezone) ?? FALLBACK_TIMEZONE
}

/** The calendar day `now` falls on in `timezone` (a bad zone reads as Vietnam). */
export function localDateIn(timezone: string, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: validTimezone(timezone) ? timezone : FALLBACK_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export const planToday = (plan: CanonicalSupportPlan, now = new Date()) =>
  localDateIn(planTimezone(plan), now)

export function joinOccurrences(
  plan: CanonicalSupportPlan,
  occurrences: readonly ActionOccurrence[],
): PlannedOccurrence[] {
  const actions = new Map(
    planActions(plan).map((action) => [action.actionId, action]),
  )
  return occurrences.flatMap((occurrence) => {
    const action = actions.get(occurrence.actionId)
    return action && action.actionType === occurrence.actionType
      ? [{ occurrence, action }]
      : []
  })
}

/** The 14-day review is driven by the cycle state, never by its reminder row; a hidden row is not shown work. */
export const isDailyWork = ({ action, occurrence }: PlannedOccurrence) =>
  action.actionType !== 'REASSESSMENT_SCREENING' && !occurrence.hidden

export function todayRows(
  plan: CanonicalSupportPlan,
  occurrences: readonly ActionOccurrence[],
  today: string,
): PlannedOccurrence[] {
  return joinOccurrences(plan, occurrences)
    .filter((item) => item.occurrence.localDate === today && isDailyWork(item))
    .sort((left, right) =>
      left.occurrence.scheduledAt.localeCompare(right.occurrence.scheduledAt),
    )
}

/** Manual "đã xong": an open row of an active plan and action, of a kind the plan lets the user tick. */
export const canCompleteRow = (
  plan: CanonicalSupportPlan,
  { occurrence, action }: PlannedOccurrence,
) =>
  occurrence.representationMode === 'NATIVE_V3' &&
  plan.status === 'ACTIVE' &&
  action.status === 'ACTIVE' &&
  occurrence.state === 'SCHEDULED' &&
  (action.actionType === 'RESOURCE' ||
    action.actionType === 'ROUTINE_SELF_MANAGEMENT')

/** Where the owning feature lives; the plan never marks anything done by navigating. */
export function actionDestination(
  plan: CanonicalSupportPlan,
  { occurrence, action }: PlannedOccurrence,
  today: string,
): Href | undefined {
  const open =
    plan.status === 'ACTIVE' &&
    action.status === 'ACTIVE' &&
    occurrence.state === 'SCHEDULED'
  switch (action.actionType) {
    case 'EMOTION_CHECK_IN':
      return open
        ? {
            pathname: '/(user)/user',
            params: {
              occurrenceId: occurrence.occurrenceId,
              actionId: occurrence.actionId,
              focus: 'emotion',
            },
          }
        : undefined
    case 'JOURNAL':
      return open &&
        isSupportedJournalAction(action) &&
        Boolean(plan.activatedAt && action.activatedAt) &&
        occurrence.localDate === today
        ? {
            pathname: '/(user)/journal',
            params: {
              source: 'journal',
              occurrenceId: occurrence.occurrenceId,
              actionId: occurrence.actionId,
              localDate: occurrence.localDate,
            },
          }
        : undefined
    case 'RESOURCE':
      return action.source?.ownerDomain === 'CONTENT'
        ? {
            pathname: '/(user)/resources/[resourceId]',
            params: {
              resourceId: action.source.sourceId,
              date: occurrence.localDate,
            },
          }
        : undefined
    case 'PROFESSIONAL_SUPPORT':
      return {
        pathname: '/(user)/specialists',
        params: { planActionId: action.actionId },
      }
    default:
      return undefined
  }
}
