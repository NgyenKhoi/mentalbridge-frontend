// Ported from mentalbridge/features/mam/assist/use-plan-assist.ts; keep in sync.
// Support plan (Mầm assist v1): "Hôm nay còn {n} việc. Làm việc ngắn nhất cùng Mầm?". Opening an activity is not
// completing it (support-plan-policy-v3): the one write, "đã xong hôm nay", needs the user's own confirm button.
//   GET /api/v1/service-credits (the Plus gate); the write is the screen's own
//   PUT /api/v2/support-plan-occurrences/{id}/state (`complete`), a stale version (409/412) reloads the day.
// On mobile an activity opens its own screen over the plan, which then loses focus: Mầm's offer leaves with it
// (the web's "waits quietly while the check-in dialog is open").
import { router } from 'expo-router'
import { useState } from 'react'

import { ApiError } from '@/api/api-error'
import type {
  ActionOccurrence,
  CanonicalSupportPlan,
} from '@/support-plan/support-plan-action-contract'

import {
  useAssistGate,
  useAssistPlan,
  usePublishMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from '../mam-assist'
import { useAssistApi } from './assist-api'
import { ASK_MOTION, ERROR_MOTION, OK_MOTION } from './assist-motion'
import {
  actionDestination,
  canCompleteRow,
  todayRows,
  type PlannedOccurrence,
} from './plan-rows'

export type PlanTask = Readonly<{
  item: PlannedOccurrence
  open: number
  minutes: number | null
  destination: ReturnType<typeof actionDestination>
  canComplete: boolean
}>

/** Today's open work (never the 14-day review reminder) and its shortest usable activity. */
export function shortestOpenToday(
  plan: CanonicalSupportPlan,
  occurrences: readonly ActionOccurrence[],
  today: string,
): PlanTask | null {
  const open = todayRows(plan, occurrences, today).filter(
    ({ occurrence }) => occurrence.state === 'SCHEDULED',
  )
  const usable = open.flatMap((item) => {
    const destination = actionDestination(plan, item, today)
    const canComplete = canCompleteRow(plan, item)
    if (!destination && !canComplete) return []
    const known = item.action.schedules
      .filter((schedule) => schedule.status !== 'ENDED')
      .map((schedule) => schedule.estimatedDurationMinutes)
      .filter((minutes): minutes is number => typeof minutes === 'number')
    return [
      {
        item,
        open: open.length,
        minutes: known.length ? Math.min(...known) : null,
        destination,
        canComplete,
      },
    ]
  })
  // Array.sort is stable: with no known duration the first in time order wins.
  return (
    usable.sort(
      (a, b) =>
        (a.minutes ?? Number.POSITIVE_INFINITY) -
        (b.minutes ?? Number.POSITIVE_INFINITY),
    )[0] ?? null
  )
}

type Flow =
  | Readonly<{ s: 'ask' }>
  | Readonly<{ s: 'confirm'; busy?: boolean; error?: boolean }>
  | Readonly<{ s: 'ended'; tone: 'ok' | 'error'; message: string }>

export function useSupportPlanAssist({
  plan,
  occurrences,
  ready,
  today,
  complete,
  reload,
}: Readonly<{
  plan: CanonicalSupportPlan | undefined
  occurrences: readonly ActionOccurrence[]
  /** Today's occurrences have been read for this plan. */
  ready: boolean
  today: string
  /** The screen's own write for "đã xong"; throws on failure. */
  complete: (item: PlannedOccurrence) => Promise<void>
  reload: () => Promise<unknown> | void
}>) {
  const api = useAssistApi()
  const gate = useAssistGate('support-plan')
  const access = useAssistPlan(gate.open, api)
  const [closed, setClosed] = useState(false)
  const [flow, setFlow] = useState<Flow>({ s: 'ask' })
  const build = (): MamAssistSpec | null => {
    if (closed || !gate.open) return null
    const later = () => {
      gate.later()
      setClosed(true)
    }
    const laterButton: AssistButton = {
      label: 'Để sau',
      tone: 'later',
      onClick: later,
    }
    const base = { key: 'support-plan', onLater: later }
    if (access.status === 'free')
      return {
        ...base,
        text: 'Gói Plus để Mầm làm cùng bạn việc ngắn nhất hôm nay.',
        motion: ASK_MOTION,
        body: {
          kind: 'note',
          status: '',
          tone: 'plain',
          buttons: [
            { label: 'Xem gói Plus', tone: 'primary', href: '/subscription' },
            laterButton,
          ],
        },
      }
    if (access.status !== 'paid' || !plan || !ready) return null
    const task = shortestOpenToday(plan, occurrences, today)
    if (!task && flow.s !== 'ended') return null
    return buildPaid({ base, laterButton, task })
  }
  usePublishMamAssist(build())

  function buildPaid({
    base,
    laterButton,
    task,
  }: Readonly<{
    base: Readonly<{ key: string; onLater: () => void }>
    laterButton: AssistButton
    task: PlanTask | null
  }>): MamAssistSpec | null {
    if (flow.s === 'ended')
      return {
        ...base,
        text: flow.message,
        motion: flow.tone === 'ok' ? OK_MOTION : ERROR_MOTION,
        body: {
          kind: 'note',
          status: flow.message,
          tone: flow.tone,
          buttons: [
            { label: 'Xong', tone: 'primary', onClick: () => setClosed(true) },
          ],
        },
      }
    if (!task) return null
    const { destination } = task
    const title = task.item.action.presentation.title
    if (flow.s === 'ask')
      return {
        ...base,
        text: `Hôm nay còn ${task.open} việc. Làm việc ngắn nhất cùng Mầm?`,
        motion: ASK_MOTION,
        body: {
          kind: 'note',
          status: `Việc ngắn nhất: ${title}`,
          tone: 'plain',
          title,
          ...(task.minutes ? { detail: `Khoảng ${task.minutes} phút` } : {}),
          buttons: [
            ...(destination
              ? [
                  {
                    label: 'Làm ngay',
                    tone: 'primary' as const,
                    onClick: () => router.push(destination),
                  },
                ]
              : []),
            ...(task.canComplete
              ? [
                  {
                    label: 'Đánh dấu đã xong',
                    tone: (destination ? 'secondary' : 'primary') as
                      'primary' | 'secondary',
                    onClick: () => setFlow({ s: 'confirm' }),
                  },
                ]
              : []),
            laterButton,
          ],
        },
      }
    const confirm = async () => {
      setFlow({ s: 'confirm', busy: true })
      try {
        await complete(task.item)
        setFlow({ s: 'ended', tone: 'ok', message: 'Đã đánh dấu xong.' })
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 409 || error.status === 412)
        ) {
          // The activity changed elsewhere: read it again and let the user look.
          await reload()
          setFlow({
            s: 'ended',
            tone: 'error',
            message: 'Việc này vừa được cập nhật. Bạn xem lại danh sách nhé.',
          })
          return
        }
        setFlow({ s: 'confirm', error: true })
      }
    }
    return {
      ...base,
      text: `Đánh dấu “${title}” là đã xong hôm nay?`,
      motion: flow.error ? ERROR_MOTION : ASK_MOTION,
      body: {
        kind: 'confirm',
        rows: [],
        ...(flow.busy ? { busy: flow.busy } : {}),
        ...(flow.error ? { error: 'Chưa lưu được, thử lại nhé.' } : {}),
        buttons: [
          {
            label: flow.error ? 'Thử lại' : 'Xác nhận',
            tone: 'primary',
            disabled: flow.busy ?? false,
            onClick: () => void confirm(),
          },
          {
            label: 'Chưa',
            tone: 'secondary',
            disabled: flow.busy ?? false,
            onClick: () => setFlow({ s: 'ask' }),
          },
          laterButton,
        ],
      },
    }
  }
}
