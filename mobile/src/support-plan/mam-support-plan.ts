// Ported from mentalbridge/features/support-plan/workspace/mam-support-plan.ts and selectTodayFocus
// (workspace-model.ts); keep in sync.
import { useCallback, useRef } from 'react'

import {
  actionDestination,
  canCompleteRow,
  isDailyWork,
  joinOccurrences,
  planActions,
  type PlanAction,
  type PlannedOccurrence,
} from '@/mam/assist/plan-rows'
import type { MamAnswer, MamTargetKind } from '@/mam/core/mam-targets'

import type { PlanTab } from './SupportPlanHeader'
import type { SupportPlanActionApi } from './support-plan-action-api'
import type {
  ActionOccurrence,
  CanonicalSupportPlan,
} from './support-plan-action-contract'

export type TodayFocus =
  | { kind: 'RESUME' }
  | { kind: 'REVIEW_DUE'; action?: PlanAction }
  | (PlannedOccurrence & { kind: 'OCCURRENCE'; later: PlannedOccurrence[] })
  | { kind: 'DONE_FOR_TODAY'; nextDate?: string }
  | { kind: 'NOTHING_TODAY'; nextDate?: string }

const isOpen = (item: PlannedOccurrence) =>
  item.occurrence.state === 'SCHEDULED' && isDailyWork(item)

const SKIP_TYPES = [
  'RESOURCE',
  'ROUTINE_SELF_MANAGEMENT',
  'JOURNAL',
  'EMOTION_CHECK_IN',
]

/** The one thing the Today tab leads with: the first usable open activity of today, or why there is none. */
export function selectTodayFocus(
  plan: CanonicalSupportPlan,
  occurrences: readonly ActionOccurrence[],
  today: string,
  reviewDue: boolean,
): TodayFocus {
  if (plan.status === 'PAUSED') return { kind: 'RESUME' }
  if (reviewDue) {
    const action = planActions(plan).find(
      (entry) =>
        entry.actionType === 'REASSESSMENT_SCREENING' &&
        entry.status !== 'ENDED',
    )
    return action ? { kind: 'REVIEW_DUE', action } : { kind: 'REVIEW_DUE' }
  }
  const joined = joinOccurrences(plan, occurrences).sort((left, right) =>
    left.occurrence.scheduledAt.localeCompare(right.occurrence.scheduledAt),
  )
  const todays = joined.filter(
    ({ occurrence }) => occurrence.localDate === today,
  )
  const open = todays.filter(isOpen)
  if (open.length > 0) {
    // Read-only rows (ended action, unsupported type) must not take the lead (web rowCapability complete/skip).
    const usable = (item: PlannedOccurrence) =>
      canCompleteRow(plan, item) ||
      (plan.status === 'ACTIVE' &&
        item.action.status === 'ACTIVE' &&
        SKIP_TYPES.includes(item.action.actionType)) ||
      Boolean(actionDestination(plan, item, today))
    const first = open.find(usable) ?? open[0]!
    return {
      kind: 'OCCURRENCE',
      ...first,
      later: open.filter((item) => item !== first),
    }
  }
  const nextDate = joined.find(
    (item) => item.occurrence.localDate > today && isOpen(item),
  )?.occurrence.localDate
  const rest = nextDate ? { nextDate } : {}
  return todays.some(({ occurrence }) => occurrence.state === 'COMPLETED')
    ? { kind: 'DONE_FOR_TODAY', ...rest }
    : { kind: 'NOTHING_TODAY', ...rest }
}

// Reviewed copy for "Mầm giải thích" on the page: what the tab is for and what to do there. Never sent to a model
// (ADR "Explanation sources in V1").
const TAB_EXPLANATION: Record<PlanTab, string> = {
  today:
    'Tab Hôm nay cho thấy việc nên làm tiếp và những việc còn lại trong ngày. Bạn làm ngay hoặc để hôm khác.',
  plan: 'Tab Kế hoạch liệt kê các việc theo từng mục tiêu và nhịp làm. Mở một việc để xem vì sao nó có trong kế hoạch.',
  progress:
    'Tab Tiến triển tóm tắt số việc bạn đã làm và số ngày ghi cảm xúc, nhật ký trong kỳ này. Dùng nó để nhìn lại nhịp của mình.',
  adjust:
    'Tab Điều chỉnh là nơi xem lại kế hoạch, đổi lịch, tạm dừng hoặc kết thúc. Kế hoạch chỉ đổi khi bạn xác nhận.',
}

export const supportPlanTabAnswer = (tab: PlanTab): MamAnswer => ({
  text: TAB_EXPLANATION[tab],
})

const dayFormat = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  timeZone: 'UTC',
})

function dayLabel(date: string | null | undefined) {
  const value = new Date(`${date}T00:00:00Z`)
  return date && !Number.isNaN(value.getTime()) ? dayFormat.format(value) : ''
}

const nextLine = (nextDate?: string) =>
  nextDate ? ` Hoạt động tiếp theo vào ${dayLabel(nextDate)}.` : ''

/**
 * "Nên bắt đầu từ đâu?" from the same focus the Today tab leads with: no model, no new ranking. The lead appears
 * only when the focus card is on the screen as a Mầm target.
 */
export function supportPlanStartAnswer(
  focus: TodayFocus,
  tab: PlanTab,
  isRegistered: (kind: MamTargetKind) => boolean,
  occurrences: 'ready' | 'loading' | 'failed',
): MamAnswer {
  // Without the day's occurrences the focus would claim an empty day.
  if (
    occurrences !== 'ready' &&
    ['OCCURRENCE', 'DONE_FOR_TODAY', 'NOTHING_TODAY'].includes(focus.kind)
  )
    return {
      text:
        occurrences === 'failed'
          ? 'Chưa tải được việc của hôm nay.'
          : 'Việc của hôm nay đang tải. Hỏi lại sau ít giây.',
    }
  switch (focus.kind) {
    case 'OCCURRENCE': {
      const text = `Việc nên làm tiếp: “${focus.action.presentation.title}”.`
      if (isRegistered('support-plan.focus'))
        return {
          text,
          focusKind: 'support-plan.focus',
          focusLabel: 'Đến việc này',
        }
      return { text: tab === 'today' ? text : `${text} Mở tab Hôm nay để làm.` }
    }
    case 'RESUME':
      return {
        text: 'Kế hoạch đang tạm dừng. Bấm “Tiếp tục kế hoạch” ở tab Hôm nay.',
      }
    case 'REVIEW_DUE':
      return {
        text: 'Đã đến lúc xem lại kế hoạch. Bấm “Xem lại kế hoạch” ở tab Hôm nay.',
      }
    case 'DONE_FOR_TODAY':
      return {
        text: `Bạn đã xong việc của hôm nay.${nextLine(focus.nextDate)}`,
      }
    case 'NOTHING_TODAY':
      return {
        text: `Hôm nay không có hoạt động nào.${nextLine(focus.nextDate)}`,
      }
  }
}

export type MamActionExplain = (
  supportPlanId: string,
  actionId: string,
  surface: 'TODAY' | 'PLAN',
  signal?: AbortSignal,
) => Promise<MamAnswer>

type Flight = { key: string; promise: Promise<MamAnswer>; waiting: number }

/**
 * The Care `EXPLAIN_ACTION` request behind a card's Mầm answer, serialized like the web: one request at a time for
 * the whole screen, and asking again for the same action and surface shares it. Any other request meanwhile is
 * refused (Mầm shows its fallback, no second POST). A failure rejects, so Mầm shows its fallback.
 * shortcut: the mobile client takes no abort signal, so an abandoned request still finishes over HTTP; the slot is
 * freed as soon as every waiter left. Upgrade when the action client accepts a signal.
 */
export function useMamActionExplain(
  api: Pick<SupportPlanActionApi, 'requestCompanionExplanation'>,
): MamActionExplain {
  const inFlight = useRef<Flight | null>(null)
  return useCallback(
    (supportPlanId, actionId, surface, signal) => {
      const key = `${actionId}:${surface}`
      if (inFlight.current && inFlight.current.key !== key)
        return Promise.reject(new Error('Another explanation is running'))
      if (signal?.aborted) return Promise.reject(new Error('Aborted'))
      let flight = inFlight.current
      if (!flight) {
        const started: Flight = {
          key,
          waiting: 0,
          promise: api
            .requestCompanionExplanation(supportPlanId, actionId, surface)
            .then((response): MamAnswer => ({
              text: response.text,
              // A template answer is shown as is, with no AI note.
              ...(response.delivery === 'GENERATED' ? { generated: true } : {}),
            }))
            .finally(() => {
              if (inFlight.current === started) inFlight.current = null
            }),
        }
        flight = started
        inFlight.current = started
      }
      const joined = flight
      joined.waiting += 1
      signal?.addEventListener(
        'abort',
        () => {
          if (inFlight.current !== joined) return
          joined.waiting -= 1
          if (joined.waiting <= 0) inFlight.current = null
        },
        { once: true },
      )
      return joined.promise
    },
    [api],
  )
}
