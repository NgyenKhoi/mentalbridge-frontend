// Ported from mentalbridge/features/mam/assist/assist-slot-flow.ts; keep in sync.

/* eslint-disable react-hooks/refs -- the refs are read only inside button handlers, never while rendering */

// The booking-shaped Mầm assist flow, shared by "Tìm lịch trống" (specialists) and "Đổi giờ" (an appointment):
// ask -> up to 3 exact slots -> confirm card -> one write, only after the user presses the confirm button.
import { randomUUID } from 'expo-crypto'
import { useRef, useState } from 'react'

import { ApiError } from '@/api/api-error'
import type { CreditAccount } from '@/appointments/appointment-contract'
import type {
  DiscoveryItem,
  DiscoverySlot,
} from '@/discovery/discovery-contract'

import { shiftLocalDate, localToday } from '../core/companion-copy'
import {
  useAssistGate,
  useAssistPlan,
  type AssistButton,
  type MamAssistBody,
  type MamAssistSpec,
} from '../mam-assist'
import { useAssistApi, type AssistApi } from './assist-api'
import {
  ASK_MOTION,
  ERROR_MOTION,
  OK_MOTION,
  THINK_MOTION,
} from './assist-motion'
import { errorMessage } from './appointment-errors'

export type AssistDay = 'today' | 'tomorrow' | string

export type SlotChoice = Readonly<{
  id: string
  specialistId: string
  specialistName: string
  startAt: string
  endAt: string
  timezone: string
  modality: DiscoverySlot['modality']
}>

/** The first `limit` selectable slots in the server's own order (never re-ranked, never by rating). */
export function flattenSlots(
  items: readonly Pick<
    DiscoveryItem,
    'specialistAccountId' | 'displayName' | 'selectableSlots'
  >[],
  limit = 3,
): SlotChoice[] {
  const out: SlotChoice[] = []
  for (const item of items)
    for (const slot of [...item.selectableSlots].sort((a, b) =>
      a.startAt.localeCompare(b.startAt),
    )) {
      if (out.length >= limit) return out
      out.push({
        id: slot.id,
        specialistId: item.specialistAccountId,
        specialistName: item.displayName,
        startAt: slot.startAt,
        endAt: slot.endAt,
        timezone: slot.timezone,
        modality: slot.modality,
      })
    }
  return out
}

/** "14:00 thứ Sáu 05/12" in the slot's own zone. */
export function slotTimeLabel(startAt: string, timezone: string) {
  const date = new Date(startAt)
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('vi-VN', { timeZone: timezone, ...options }).format(
      date,
    )
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
  const weekday = part({ weekday: 'long' }).toLocaleLowerCase('vi-VN')
  const [day, month] = [part({ day: '2-digit' }), part({ month: '2-digit' })]
  return `${time} ${weekday} ${day}/${month}`
}

/** [from, to) of a local day, never earlier than now. */
export function dayBounds(day: AssistDay, now = new Date()) {
  const date =
    day === 'today'
      ? localToday()
      : day === 'tomorrow'
        ? shiftLocalDate(localToday(), 1)
        : day
  const [year, month, dayOfMonth] = date.split('-').map(Number) as [
    number,
    number,
    number,
  ]
  const start = new Date(year, month - 1, dayOfMonth)
  const end = new Date(year, month - 1, dayOfMonth + 1)
  return {
    from: new Date(Math.max(start.getTime(), now.getTime())).toISOString(),
    to: end.toISOString(),
  }
}

const GONE = new Set(['APPOINTMENT_SLOT_UNAVAILABLE', 'APPOINTMENT_SLOT_STALE'])
const NO_RETRY = new Set([
  'APPOINTMENT_RESERVATION_LIMIT_REACHED',
  'APPOINTMENT_CREDIT_UNAVAILABLE',
  'PAID_PLAN_REQUIRED',
  'APPOINTMENT_REPLACEMENT_NOT_ACTIVE',
  'APPOINTMENT_CHANGE_WINDOW_CLOSED',
])

/** The exact slot disappeared between the list and the confirm button. */
export class SlotGoneError extends Error {}

export const GONE_COPY = 'Khung giờ vừa có người đặt, chọn giờ khác nhé.'
export const NETWORK_COPY = 'Chưa kết nối được. Bạn thử lại nhé.'

type Flow =
  | Readonly<{ s: 'ask' }>
  | Readonly<{ s: 'loading' }>
  | Readonly<{ s: 'slots'; rows: readonly SlotChoice[]; notice?: string }>
  | Readonly<{
      s: 'confirm'
      choice: SlotChoice
      rows: readonly SlotChoice[]
      busy?: boolean
      warning?: string
      error?: string
      retry?: boolean
    }>
  | Readonly<{
      s: 'ended'
      message: string
      tone: 'ok' | 'error'
      retry?: () => void
    }>

export type SlotFlowOptions = Readonly<{
  page: string
  /** Page-specific condition (an appointment that can be changed, ...). */
  enabled: boolean
  teaser: string
  ask: string
  /** Day chips and a date choice (booking), else one "Xem giờ khác" button (reschedule). */
  days: boolean
  /** Read credits and capacity for the confirm card (booking only). */
  credits: boolean
  load: (day: AssistDay, api: AssistApi) => Promise<SlotChoice[]>
  confirmRows: (
    choice: SlotChoice,
    account: CreditAccount | null,
  ) => readonly Readonly<{ term: string; detail: string }>[]
  /** Copy that refuses the write before it is tried (no credit, no capacity). */
  refuse?: (account: CreditAccount | null) => string | null
  confirmLabel: string
  /**
   * Re-reads the slot, then writes. Returns a warning to show (the user presses the confirm button again to accept it)
   * or nothing when the write happened.
   */
  commit: (
    choice: SlotChoice,
    idempotencyKey: string,
    warned: boolean,
    api: AssistApi,
  ) => Promise<string | void>
  /** Shown after the write; without it Mầm hands over to the page's own moment and the bubble ends. */
  sent?: string
}>

export function useAssistSlotFlow(o: SlotFlowOptions): MamAssistSpec | null {
  const api = useAssistApi()
  const gate = useAssistGate(o.page)
  const plan = useAssistPlan(gate.open && o.enabled, api)
  const [closed, setClosed] = useState(false)
  const [flow, setFlow] = useState<Flow>({ s: 'ask' })
  const day = useRef<AssistDay>('today')
  const [account, setAccount] = useState<CreditAccount | null>(null)
  const key = useRef('')
  const warned = useRef(false)
  const run = useRef(0)

  const later = () => {
    gate.later()
    setClosed(true)
  }
  const finish = () => setClosed(true)

  if (closed || !gate.open || !o.enabled || !api) return null
  if (plan.status !== 'paid' && plan.status !== 'free') return null
  const base = { key: o.page, onLater: later }
  const laterButton: AssistButton = {
    label: 'Để sau',
    tone: 'later',
    onClick: later,
  }
  if (plan.status === 'free')
    return {
      ...base,
      text: o.teaser,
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

  const show = async (next: AssistDay, notice?: string) => {
    day.current = next
    const current = ++run.current
    setFlow({ s: 'loading' })
    try {
      const [rows, credits] = await Promise.all([
        o.load(next, api),
        o.credits ? api.credits().catch(() => null) : Promise.resolve(null),
      ])
      if (current !== run.current) return
      setAccount(credits)
      setFlow({ s: 'slots', rows, ...(notice ? { notice } : {}) })
    } catch {
      if (current !== run.current) return
      setFlow({
        s: 'ended',
        tone: 'error',
        message: 'Chưa tải được lịch trống. Bạn thử lại nhé.',
        retry: () => void show(next),
      })
    }
  }

  const pick = (choice: SlotChoice, rows: readonly SlotChoice[]) => {
    key.current = `assist-${randomUUID()}`
    warned.current = false
    const refused = o.refuse?.(account)
    if (refused) setFlow({ s: 'ended', tone: 'error', message: refused })
    else setFlow({ s: 'confirm', choice, rows })
  }

  const confirm = async (
    choice: SlotChoice,
    rows: readonly SlotChoice[],
  ): Promise<void> => {
    setFlow({ s: 'confirm', choice, rows, busy: true })
    try {
      const warning = await o.commit(choice, key.current, warned.current, api)
      if (warning) {
        warned.current = true
        setFlow({ s: 'confirm', choice, rows, warning })
        return
      }
      if (o.sent) setFlow({ s: 'ended', tone: 'ok', message: o.sent })
      else finish()
    } catch (error) {
      if (
        error instanceof SlotGoneError ||
        (error instanceof ApiError && GONE.has(error.code))
      ) {
        void show(day.current, GONE_COPY)
        return
      }
      if (error instanceof ApiError)
        setFlow({
          s: 'confirm',
          choice,
          rows,
          error: errorMessage(error),
          retry: !NO_RETRY.has(error.code),
        })
      else
        setFlow({
          s: 'confirm',
          choice,
          rows,
          error: NETWORK_COPY,
          retry: true,
        })
    }
  }

  const dayChips: AssistButton[] = [
    { label: 'Hôm nay', tone: 'secondary', onClick: () => void show('today') },
    {
      label: 'Ngày mai',
      tone: 'secondary',
      onClick: () => void show('tomorrow'),
    },
  ]
  const date = {
    label: 'Chọn ngày',
    min: localToday(),
    max: shiftLocalDate(localToday(), 30),
    onPick: (value: string) => value && void show(value),
  }
  const choices = (): MamAssistBody =>
    o.days
      ? { kind: 'choices', chips: dayChips, date, buttons: [laterButton] }
      : {
          kind: 'choices',
          chips: [],
          buttons: [
            {
              label: 'Xem giờ khác',
              tone: 'primary',
              onClick: () => void show('any'),
            },
            laterButton,
          ],
        }

  switch (flow.s) {
    case 'ask':
      return { ...base, text: o.ask, motion: ASK_MOTION, body: choices() }
    case 'loading':
      return {
        ...base,
        text: o.days ? 'Mầm đang tìm lịch trống…' : 'Mầm đang tìm giờ khác…',
        motion: THINK_MOTION,
        body: { kind: 'loading', status: 'Mầm đang tìm lịch trống' },
      }
    case 'slots': {
      if (flow.rows.length === 0)
        return {
          ...base,
          text: o.days
            ? 'Ngày này chưa có lịch trống. Mình thử ngày khác nhé?'
            : 'Chuyên gia chưa có giờ trống khác. Bạn quay lại sau nhé.',
          motion: ERROR_MOTION,
          body: o.days
            ? { kind: 'choices', chips: dayChips, date, buttons: [laterButton] }
            : {
                kind: 'note',
                status: '',
                tone: 'plain',
                buttons: [laterButton],
              },
        }
      const { rows } = flow
      return {
        ...base,
        text: flow.notice ?? 'Mầm thấy các giờ này nè. Bạn chọn một giờ nhé.',
        motion: flow.notice ? ERROR_MOTION : ASK_MOTION,
        body: {
          kind: 'slots',
          status: `${flow.notice ? `${flow.notice} ` : ''}Có ${rows.length} khung giờ`,
          rows: rows.map((choice) => ({
            id: choice.id,
            title: choice.specialistName,
            time: slotTimeLabel(choice.startAt, choice.timezone),
            modality: choice.modality,
            onPick: () => pick(choice, rows),
          })),
          buttons: [
            ...(o.days
              ? [
                  {
                    label: 'Chọn ngày khác',
                    tone: 'secondary' as const,
                    onClick: () => setFlow({ s: 'ask' }),
                  },
                ]
              : []),
            laterButton,
          ],
        },
      }
    }
    case 'confirm': {
      const { choice, rows } = flow
      return {
        ...base,
        text: 'Mầm giữ chỗ giúp bạn khung giờ này nhé?',
        motion: ASK_MOTION,
        body: {
          kind: 'confirm',
          rows: o.confirmRows(choice, account),
          ...(flow.warning ? { warning: flow.warning } : {}),
          ...(flow.error ? { error: flow.error } : {}),
          ...(flow.busy ? { busy: flow.busy } : {}),
          buttons: [
            ...(flow.error && !flow.retry
              ? []
              : [
                  {
                    label: flow.error ? 'Thử lại' : o.confirmLabel,
                    tone: 'primary' as const,
                    disabled: flow.busy ?? false,
                    onClick: () => void confirm(choice, rows),
                  },
                ]),
            {
              label: 'Chọn giờ khác',
              tone: 'secondary',
              disabled: flow.busy ?? false,
              onClick: () => setFlow({ s: 'slots', rows }),
            },
            laterButton,
          ],
        },
      }
    }
    case 'ended':
      return {
        ...base,
        text: flow.message,
        motion: flow.tone === 'ok' ? OK_MOTION : ERROR_MOTION,
        body: {
          kind: 'note',
          status: flow.message,
          tone: flow.tone,
          buttons: [
            ...(flow.retry
              ? [
                  {
                    label: 'Thử lại',
                    tone: 'primary' as const,
                    onClick: flow.retry,
                  },
                ]
              : []),
            flow.tone === 'ok'
              ? { label: 'Xong', tone: 'primary', onClick: finish }
              : laterButton,
          ],
        },
      }
  }
}

/** Re-reads the exact slot right before the write; a missing slot or a missing specialist is "gone". */
export async function rereadSlot(choice: SlotChoice, api: AssistApi) {
  try {
    const item = await api.specialist(choice.specialistId, {
      from: choice.startAt,
      to: choice.endAt,
    })
    if (
      item.selectableSlots.some(
        (slot) => slot.id === choice.id && slot.startAt === choice.startAt,
      )
    )
      return
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error
  }
  throw new SlotGoneError()
}

/** Error copy of the appointments screen for one API code. */
export const codeCopy = (code: string) =>
  errorMessage(new ApiError({ message: code, code }))
