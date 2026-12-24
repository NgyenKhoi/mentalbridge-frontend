'use client'

// /support-plan: "Hôm nay còn {n} việc. Làm việc ngắn nhất cùng Mầm?" (Mầm assist v1). Opening an activity is not
// completing it (support-plan-policy-v3): the one write, "đã xong hôm nay", needs the user's own confirm button.
import { useState } from 'react'

import { ApiError } from '@/lib/api/api-error'
import type { PlanAccessStatus } from '@/features/support-plan-access/plan-access'
import type { SupportPlanV3 } from '@/features/support-plan/api/support-plan-contract'
import { actionDestination } from '@/features/support-plan/workspace/workspace-links'
import {
  rowCapability,
  todayRows,
  type PlannedOccurrence,
} from '@/features/support-plan/workspace/workspace-model'
import type { ActionOccurrence } from '@/features/support-plan/api/support-plan-contract'
import { ASK_MOTION, ERROR_MOTION, OK_MOTION } from './assist-motion'
import { BOOK_HREF, helpSpec } from './assist-help'
import {
  useAssistGate,
  usePublishMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from './mam-assist'

export type PlanTask = Readonly<{
  item: PlannedOccurrence
  open: number
  minutes: number | null
  href: string | undefined
  canComplete: boolean
}>

/** Today's open work (never the 14-day review reminder) and its shortest usable activity. */
export function shortestOpenToday(
  plan: SupportPlanV3,
  occurrences: ActionOccurrence[],
  today: string,
): PlanTask | null {
  const open = todayRows(plan, occurrences, today).filter(
    ({ occurrence }) => occurrence.state === 'SCHEDULED',
  )
  const usable = open.flatMap((item) => {
    const href = actionDestination(plan, item, today)?.href
    // A plan resource opens from its card on /resources, so the user also sees the library (owner 2026-12-01).
    const via =
      href && item.action.actionType === 'RESOURCE'
        ? `/resources?planAction=${encodeURIComponent(item.action.actionId)}#plan-resources`
        : href
    const canComplete =
      item.occurrence.representationMode === 'NATIVE_V3' &&
      rowCapability(plan, item, false).complete
    if (!href && !canComplete) return []
    const known = item.action.schedules
      .filter((schedule) => schedule.status !== 'ENDED')
      .map((schedule) => schedule.estimatedDurationMinutes)
      .filter((minutes): minutes is number => typeof minutes === 'number')
    return [
      {
        item,
        open: open.length,
        minutes: known.length ? Math.min(...known) : null,
        href: via,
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
  status,
  plan,
  occurrences,
  ready,
  today,
  complete,
  reload,
  openCheckIn,
}: Readonly<{
  status: PlanAccessStatus
  plan: SupportPlanV3 | undefined
  occurrences: ActionOccurrence[]
  /** Today's occurrences have been read for this plan. */
  ready: boolean
  today: string
  /** The page's own write for "đã xong"; throws on failure. */
  complete: (item: PlannedOccurrence) => Promise<void>
  reload: () => Promise<void> | void
  /** The page opens today's check-in itself (a dialog over the plan). */
  openCheckIn?: (item: PlannedOccurrence) => void
}>) {
  const gate = useAssistGate('support-plan')
  const [closed, setClosed] = useState(false)
  // The activity Mầm just opened in a dialog: she waits quietly until today's next one.
  const [openedId, setOpenedId] = useState<string | null>(null)
  const [flow, setFlow] = useState<Flow>({ s: 'ask' })
  // "Nhờ Mầm giúp": the two-choice ask is showing; `asked`: the user picked the tasks, so an empty day is said, not silent.
  const [menu, setMenu] = useState(false)
  const [asked, setAsked] = useState(false)
  const [seen, setSeen] = useState(gate.reopened)
  if (seen !== gate.reopened) {
    setSeen(gate.reopened)
    setClosed(false)
    setOpenedId(null)
    setFlow({ s: 'ask' })
  }
  const emptyDay = (
    base: Readonly<{ key: string; onLater: () => void }>,
  ): MamAssistSpec => ({
    ...base,
    text: 'Hôm nay bạn không còn việc nào để làm cùng Mầm.',
    motion: OK_MOTION,
    body: {
      kind: 'note',
      status: 'Hôm nay không còn việc nào để làm cùng Mầm',
      tone: 'plain',
      buttons: [
        { label: 'Xong', tone: 'primary', onClick: () => setClosed(true) },
      ],
    },
  })
  const build = (): MamAssistSpec | null => {
    if (!gate.open) return null
    const later = () => {
      gate.later()
      setClosed(true)
      setMenu(false)
    }
    if (menu)
      return helpSpec({
        book: { href: BOOK_HREF },
        tasks: {
          onClick: () => {
            setMenu(false)
            setAsked(true)
          },
        },
        onLater: later,
      })
    if (closed) return null
    const laterButton: AssistButton = {
      label: 'Để sau',
      tone: 'later',
      onClick: later,
    }
    const base = { key: 'support-plan', onLater: later }
    if (status === 'free')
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
    if (status !== 'paid' || !plan || !ready) return null
    const task = shortestOpenToday(plan, occurrences, today)
    if (task && task.item.occurrence.occurrenceId === openedId) return null
    if (!task && flow.s !== 'ended') return asked ? emptyDay(base) : null
    return buildPaid({ base, laterButton, task, flow, setFlow, setClosed })
  }
  usePublishMamAssist(build())

  return {
    askHelp: gate.canAsk
      ? () => {
          gate.reopen()
          setMenu(true)
        }
      : null,
    askTasks: gate.canAsk
      ? () => {
          gate.reopen()
          setAsked(true)
        }
      : null,
  }

  function buildPaid({
    base,
    laterButton,
    task,
    flow: current,
    setFlow: set,
    setClosed: close,
  }: Readonly<{
    base: Readonly<{ key: string; onLater: () => void }>
    laterButton: AssistButton
    task: PlanTask | null
    flow: Flow
    setFlow: (value: Flow) => void
    setClosed: (value: boolean) => void
  }>): MamAssistSpec | null {
    if (current.s === 'ended')
      return {
        ...base,
        text: current.message,
        motion: current.tone === 'ok' ? OK_MOTION : ERROR_MOTION,
        body: {
          kind: 'note',
          status: current.message,
          tone: current.tone,
          buttons: [
            { label: 'Xong', tone: 'primary', onClick: () => close(true) },
          ],
        },
      }
    if (!task) return null
    const title = task.item.action.presentation.title
    if (current.s === 'ask')
      return {
        ...base,
        text: `Hôm nay còn ${task.open} việc. Làm việc ngắn nhất cùng Mầm?`,
        motion: ASK_MOTION,
        body: {
          kind: 'note',
          status: `Việc ngắn nhất: ${title}`,
          tone: 'plain',
          title,
          detail: task.minutes ? `Khoảng ${task.minutes} phút` : undefined,
          buttons: [
            ...(task.href
              ? [
                  openCheckIn &&
                  task.item.action.actionType === 'EMOTION_CHECK_IN'
                    ? {
                        label: 'Làm ngay',
                        tone: 'primary' as const,
                        onClick: () => {
                          setOpenedId(task.item.occurrence.occurrenceId)
                          openCheckIn(task.item)
                        },
                      }
                    : {
                        label: 'Làm ngay',
                        tone: 'primary' as const,
                        href: task.href,
                      },
                ]
              : []),
            ...(task.canComplete
              ? [
                  {
                    label: 'Đánh dấu đã xong',
                    tone: (task.href ? 'secondary' : 'primary') as
                      'primary' | 'secondary',
                    onClick: () => set({ s: 'confirm' }),
                  },
                ]
              : []),
            laterButton,
          ],
        },
      }
    const confirm = async () => {
      set({ s: 'confirm', busy: true })
      try {
        await complete(task.item)
        set({ s: 'ended', tone: 'ok', message: 'Đã đánh dấu xong.' })
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 409 || error.status === 412)
        ) {
          // The activity changed elsewhere: read it again and let the user look.
          await reload()
          set({
            s: 'ended',
            tone: 'error',
            message: 'Việc này vừa được cập nhật. Bạn xem lại danh sách nhé.',
          })
          return
        }
        set({ s: 'confirm', error: true })
      }
    }
    return {
      ...base,
      text: `Đánh dấu “${title}” là đã xong hôm nay?`,
      motion: current.error ? ERROR_MOTION : ASK_MOTION,
      body: {
        kind: 'confirm',
        rows: [],
        busy: current.busy,
        error: current.error ? 'Chưa lưu được, thử lại nhé.' : undefined,
        buttons: [
          {
            label: current.error ? 'Thử lại' : 'Xác nhận',
            tone: 'primary',
            disabled: current.busy,
            onClick: () => void confirm(),
          },
          {
            label: 'Chưa',
            tone: 'secondary',
            disabled: current.busy,
            onClick: () => set({ s: 'ask' }),
          },
          laterButton,
        ],
      },
    }
  }
}
