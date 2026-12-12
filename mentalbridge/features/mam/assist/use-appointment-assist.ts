'use client'

// /appointments and /appointments/[id] (Mầm assist v1): the brief before a session within 24 h (list), a different
// time with the same specialist (detail, more than 24 h ahead), a quick rating after a completed session (detail).
// Each writes only after the user's own button; opening the prep page writes nothing.
import { useEffect, useState } from 'react'

import { appointmentBrowserClient } from '@/features/appointments/api/browser-client'
import {
  LATE_RESCHEDULE_WARNING,
  isChangeable,
  isLateConfirmed,
} from '@/features/appointments/model/appointment-errors'
import { appointmentModalityLabel } from '@/features/appointments/model/appointment-view'
import { specialistDiscoveryBrowserClient } from '@/features/specialist-discovery/api/browser-client'
import { ApiError } from '@/lib/api/api-error'
import type { Appointment } from '@/lib/consultation/consultation-validation'
import {
  flattenSlots,
  rereadSlot,
  slotTimeLabel,
  useAssistSlotFlow,
} from './assist-slot-flow'
import { ASK_MOTION, ERROR_MOTION, SENT_MOTION } from './assist-motion'
import {
  useAssistGate,
  useAssistPlan,
  usePublishMamAssist,
  type MamAssistSpec,
} from './mam-assist'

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

/** Which one offer this page visit may make; at most one, from the data on screen. */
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
  onChanged,
}: Readonly<{
  appointments: readonly Appointment[]
  focused: Appointment | undefined
  /** The list has been read (an empty list is not "no appointments yet"). */
  loaded: boolean
  onChanged?: () => void
}>) {
  // One clock per page visit: the offer is chosen from what the page showed on arrival.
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
    load: async () => {
      const from = new Date()
      const item = await specialistDiscoveryBrowserClient.detail(
        focused?.specialistAccountId ?? '',
        {
          from: from.toISOString(),
          to: new Date(from.getTime() + 30 * DAY_MS).toISOString(),
        },
      )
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
    commit: async (choice, key, warned) => {
      // Re-read the appointment: it may have changed, or crossed the 24 h line, since the offer.
      const fresh = await appointmentBrowserClient.list()
      const current = fresh.items.find((item) => item.id === focused?.id)
      if (!current || !isChangeable(current))
        throw new ApiError({
          message: 'not changeable',
          code: 'APPOINTMENT_REPLACEMENT_NOT_ACTIVE',
        })
      if (!warned && isLateConfirmed(current, fresh.generatedAt))
        return LATE_RESCHEDULE_WARNING
      await rereadSlot(choice)
      await appointmentBrowserClient.request(
        choice.id,
        choice.modality,
        key,
        current.id,
        current.version,
        current.originatingPlanActionId ?? undefined,
      )
      onChanged?.()
    },
  })
  const simple = useSimpleOffers(kind, appointments, focused, now)
  usePublishMamAssist(change ?? simple)
}

type Rated = 'unknown' | 'none' | 'sent' | 'conflict' | 'exists'

/** The prep offer and the rating offer: no slot list. */
function useSimpleOffers(
  kind: Kind,
  appointments: readonly Appointment[],
  focused: Appointment | undefined,
  now: number,
): MamAssistSpec | null {
  const simple = kind === 'prep' || kind === 'rating'
  const gate = useAssistGate(`appointments-${kind ?? 'none'}`)
  const plan = useAssistPlan(gate.open && simple)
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
    if (!read || !rateId) return
    let live = true
    appointmentBrowserClient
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
  }, [read, rateId])

  if (!simple || closed || !gate.open || plan.status !== 'paid') return null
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
            href: `/appointments/${encodeURIComponent(target.id)}`,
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
      await appointmentBrowserClient.saveRating(focused.id, stars.value)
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
      busy: stars.busy,
      error: stars.error,
      onChange: (value) => setStars({ value }),
      buttons: [
        {
          label: 'Gửi',
          tone: 'primary',
          disabled: stars.value < 1 || stars.busy,
          onClick: () => void send(),
        },
        laterButton,
      ],
    },
  }
}
