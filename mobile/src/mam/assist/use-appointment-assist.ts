// Ported from mentalbridge/features/mam/assist/use-appointment-assist.ts; keep in sync.
// Appointments list and detail (Mầm assist v1): the brief before a session within 24 h (list), a different time
// with the same specialist (detail, more than 24 h ahead), a quick rating after a completed session (detail).
// Each writes only after the user's own button; opening the prep page writes nothing.
//   change: GET /api/v1/appointments, GET /api/v1/specialists/{id}?from&to, POST /api/v1/appointments (If-Match)
//   rating: GET and PUT /api/v1/appointments/{id}/rating
import { useEffect, useState } from 'react'

import { ApiError } from '@/api/api-error'
import type { Appointment } from '@/appointments/appointment-contract'

import {
  useAssistGate,
  useAssistPlan,
  usePublishMamAssist,
  type MamAssistSpec,
} from '../mam-assist'
import { useAssistApi } from './assist-api'
import { ASK_MOTION, ERROR_MOTION, SENT_MOTION } from './assist-motion'
import {
  flattenSlots,
  rereadSlot,
  slotTimeLabel,
  useAssistSlotFlow,
} from './assist-slot-flow'
import {
  LATE_RESCHEDULE_WARNING,
  appointmentModalityLabel,
  isChangeable,
  isLateConfirmed,
} from './appointment-errors'

const DAY_MS = 24 * 3_600_000

type Kind = 'prep' | 'change' | 'rating' | null

/** The soonest confirmed session starting within 24 h (the brief window opens 24 h before). */
export function prepTarget(appointments: readonly Appointment[], now: number) {
  return [...appointments]
    .filter((item) => {
      const lead = Date.parse(item.scheduledStartAt) - now
      return item.status === 'CONFIRMED' && lead > 0 && lead <= DAY_MS
    })
    .sort((a, b) => a.scheduledStartAt.localeCompare(b.scheduledStartAt))[0]
}

/** Which one offer this screen visit may make; at most one, from the data on screen. */
export function appointmentAssistKind(
  appointments: readonly Appointment[],
  focused: Appointment | undefined,
  now: number,
): Kind {
  if (focused) {
    if (focused.status === 'COMPLETED') return 'rating'
    const lead = Date.parse(focused.scheduledStartAt) - now
    return isChangeable(focused) && lead > DAY_MS ? 'change' : null
  }
  return prepTarget(appointments, now) ? 'prep' : null
}

export function useAppointmentAssist({
  appointments,
  focused,
  loaded,
  onOpen,
  onChanged,
}: Readonly<{
  appointments: readonly Appointment[]
  /** The appointment whose detail is open; undefined on the list. */
  focused: Appointment | undefined
  /** The list has been read (an empty list is not "no appointments yet"). */
  loaded: boolean
  /** Opens one appointment's detail (the prep offer's "Chuẩn bị ngay"). */
  onOpen: (appointmentId: string) => void
  onChanged?: () => void
}>) {
  // One clock per screen visit: the offer is chosen from what the screen showed on arrival.
  const [now] = useState(() => Date.now())
  const kind = loaded ? appointmentAssistKind(appointments, focused, now) : null
  const change = useAssistSlotFlow({
    page: 'appointments-change',
    enabled: kind === 'change' && focused !== undefined,
    teaser: 'Gói Plus để Mầm tìm giờ khác giúp bạn.',
    ask: `Muốn đổi giờ với ${focused?.specialistDisplayName ?? 'chuyên gia'}?`,
    days: false,
    credits: false,
    confirmLabel: 'Đổi giờ',
    sent: 'Đã gửi yêu cầu đổi lịch. Chuyên gia sẽ xác nhận sớm.',
    load: async (_day, api) => {
      const from = new Date()
      const item = await api.specialist(focused?.specialistAccountId ?? '', {
        from: from.toISOString(),
        to: new Date(from.getTime() + 30 * DAY_MS).toISOString(),
      })
      return flattenSlots([item])
    },
    confirmRows: (choice) => [
      { term: 'Chuyên gia', detail: choice.specialistName },
      {
        term: 'Giờ cũ',
        detail: slotTimeLabel(
          focused?.scheduledStartAt ?? choice.startAt,
          focused?.timezone ?? choice.timezone,
        ),
      },
      {
        term: 'Giờ mới',
        detail: slotTimeLabel(choice.startAt, choice.timezone),
      },
      { term: 'Hình thức', detail: appointmentModalityLabel(choice.modality) },
    ],
    commit: async (choice, key, warned, api) => {
      // Re-read the appointment: it may have changed, or crossed the 24 h line, since the offer.
      const fresh = await api.appointments()
      const current = fresh.items.find((item) => item.id === focused?.id)
      if (!current || !isChangeable(current))
        throw new ApiError({
          message: 'not changeable',
          code: 'APPOINTMENT_REPLACEMENT_NOT_ACTIVE',
        })
      if (!warned && isLateConfirmed(current, fresh.generatedAt))
        return LATE_RESCHEDULE_WARNING
      await rereadSlot(choice, api)
      await api.request(
        {
          slotId: choice.id,
          modality: choice.modality,
          replacesAppointmentId: current.id,
          ...(current.originatingPlanActionId
            ? { originatingPlanActionId: current.originatingPlanActionId }
            : {}),
        },
        key,
        current.version,
      )
      onChanged?.()
    },
  })
  const simple = useSimpleOffers(kind, appointments, focused, now, onOpen)
  usePublishMamAssist(change ?? simple)
}

type Rated = 'unknown' | 'none' | 'sent' | 'conflict' | 'exists'

/** The prep offer and the rating offer: no slot list. */
function useSimpleOffers(
  kind: Kind,
  appointments: readonly Appointment[],
  focused: Appointment | undefined,
  now: number,
  onOpen: (appointmentId: string) => void,
): MamAssistSpec | null {
  const api = useAssistApi()
  const simple = kind === 'prep' || kind === 'rating'
  const gate = useAssistGate(`appointments-${kind ?? 'none'}`)
  const plan = useAssistPlan(gate.open && simple, api)
  const [closed, setClosed] = useState(false)
  const [stars, setStars] = useState<{
    value: number
    busy?: boolean
    error?: string
  }>({ value: 0 })
  const [rated, setRated] = useState<Rated>('unknown')

  // Rating is offered only when none exists yet: the rating read answers 404.
  const rateId = kind === 'rating' ? focused?.id : undefined
  const read = gate.open && plan.status === 'paid' && rateId !== undefined
  useEffect(() => {
    if (!read || !rateId || !api) return
    let live = true
    api
      .rating(rateId)
      .then(() => live && setRated('exists'))
      .catch((error: unknown) => {
        if (live)
          setRated(
            error instanceof ApiError && error.status === 404
              ? 'none'
              : 'exists',
          )
      })
    return () => {
      live = false
    }
  }, [read, rateId, api])

  if (!simple || closed || !gate.open || plan.status !== 'paid' || !api)
    return null
  const later = () => {
    gate.later()
    setClosed(true)
  }
  const laterButton = {
    label: 'Để sau',
    tone: 'later',
    onClick: later,
  } as const

  if (kind === 'prep') {
    const target = prepTarget(appointments, now)
    if (!target) return null
    const hours = Math.max(
      1,
      Math.ceil((Date.parse(target.scheduledStartAt) - now) / 3_600_000),
    )
    return {
      key: 'appointments-prep',
      onLater: later,
      text: `Còn ${hours} giờ tới buổi với ${target.specialistDisplayName}. Mình chuẩn bị tóm tắt trước buổi nhé?`,
      motion: ASK_MOTION,
      body: {
        kind: 'choices',
        chips: [],
        buttons: [
          {
            label: 'Chuẩn bị ngay',
            tone: 'primary',
            onClick: () => onOpen(target.id),
          },
          laterButton,
        ],
      },
    }
  }

  if (!focused || rated === 'unknown' || rated === 'exists') return null
  const name = focused.specialistDisplayName
  if (rated === 'sent' || rated === 'conflict')
    return {
      key: 'appointments-rating',
      onLater: later,
      text:
        rated === 'sent'
          ? 'Cảm ơn bạn, Mầm ghi lại rồi nè.'
          : 'Đánh giá đã thay đổi ở nơi khác.',
      motion: rated === 'sent' ? SENT_MOTION : ERROR_MOTION,
      body: {
        kind: 'note',
        status:
          rated === 'sent'
            ? 'Đã gửi đánh giá'
            : 'Đánh giá đã thay đổi ở nơi khác',
        tone: rated === 'sent' ? 'ok' : 'error',
        buttons: [
          { label: 'Xong', tone: 'primary', onClick: () => setClosed(true) },
        ],
      },
    }
  const send = async () => {
    if (stars.value < 1 || stars.busy) return
    setStars({ value: stars.value, busy: true })
    try {
      await api.saveRating(focused.id, stars.value)
      setRated('sent')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setRated('conflict')
        return
      }
      setStars({ value: stars.value, error: 'Chưa lưu được, thử lại nhé.' })
    }
  }
  return {
    key: 'appointments-rating',
    onLater: later,
    text: `Buổi với ${name} thế nào? Chấm nhanh nhé.`,
    motion: stars.error ? ERROR_MOTION : ASK_MOTION,
    body: {
      kind: 'stars',
      label: `Chấm buổi với ${name}`,
      value: stars.value,
      ...(stars.busy ? { busy: stars.busy } : {}),
      ...(stars.error ? { error: stars.error } : {}),
      onChange: (value) => setStars({ value }),
      buttons: [
        {
          label: 'Gửi',
          tone: 'primary',
          disabled: stars.value < 1 || (stars.busy ?? false),
          onClick: () => void send(),
        },
        laterButton,
      ],
    },
  }
}
