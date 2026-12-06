// Ported from mentalbridge/features/mam/assist/use-specialist-assist.ts; keep in sync.
// Specialists (Mầm assist v1): "Tìm lịch trống giúp bạn nhé?". Discovery is the server's own (ranked by the screened
// support area when an evaluation exists, never by rating); the write is the screen's own booking call after one
// confirm.
//   GET /api/v1/support-evaluations, GET /api/v1/specialists?from&to&limit, GET /api/v1/specialists/{id}?from&to,
//   GET /api/v1/service-credits, POST /api/v1/appointments
import { useRef } from 'react'

import { dispatchMamMoment } from '../core/mam-moments'
import { usePublishMamAssist } from '../mam-assist'
import {
  codeCopy,
  dayBounds,
  flattenSlots,
  rereadSlot,
  slotTimeLabel,
  useAssistSlotFlow,
} from './assist-slot-flow'
import { appointmentModalityLabel } from './appointment-errors'

export function useSpecialistAssist({
  enabled = true,
  originatingPlanActionId,
  onBooked,
}: Readonly<{
  /** False while the screen is not the plain specialist list (a booking review, a reschedule pick). */
  enabled?: boolean
  originatingPlanActionId?: string | null
  onBooked?: () => void
}> = {}) {
  // undefined: no evaluation (or Care unavailable), the neutral list; null: not read yet.
  const evaluation = useRef<string | undefined | null>(null)
  const spec = useAssistSlotFlow({
    page: 'specialists',
    enabled,
    teaser: 'Gói Plus để Mầm tìm lịch trống và đặt giúp bạn.',
    ask: 'Tìm lịch trống giúp bạn nhé?',
    days: true,
    credits: true,
    confirmLabel: 'Đặt giúp mình',
    load: async (day, api) => {
      if (evaluation.current === null)
        evaluation.current = await api
          .latestEvaluationId()
          .catch(() => undefined)
      const { from, to } = dayBounds(day)
      const page = await api.specialists({
        ...(evaluation.current
          ? { supportEvaluationId: evaluation.current }
          : {}),
        from,
        to,
        limit: 10,
      })
      return flattenSlots(page.items)
    },
    refuse: (account) =>
      !account
        ? null
        : account.reservationCapacity.remaining < 1
          ? codeCopy('APPOINTMENT_RESERVATION_LIMIT_REACHED')
          : account.balance.available < 1
            ? codeCopy('APPOINTMENT_CREDIT_UNAVAILABLE')
            : null,
    confirmRows: (choice, account) => [
      { term: 'Chuyên gia', detail: choice.specialistName },
      {
        term: 'Thời gian',
        detail: slotTimeLabel(choice.startAt, choice.timezone),
      },
      { term: 'Hình thức', detail: appointmentModalityLabel(choice.modality) },
      ...(account
        ? [
            {
              term: 'Buổi trong gói',
              detail: `Dùng 1 buổi · còn ${account.balance.available}`,
            },
            {
              term: 'Lịch đang giữ',
              detail: `${account.reservationCapacity.active}/${account.reservationCapacity.maximum}`,
            },
          ]
        : []),
    ],
    commit: async (choice, key, _warned, api) => {
      await rereadSlot(choice, api)
      const created = await api.request(
        {
          slotId: choice.id,
          modality: choice.modality,
          ...(originatingPlanActionId ? { originatingPlanActionId } : {}),
        },
        key,
      )
      // Mầm stays with the user while the specialist decides (the booking moment, sit_hug).
      dispatchMamMoment({
        kind: 'booking-requested',
        key: `requested:${created.id}`,
      })
      onBooked?.()
    },
  })
  usePublishMamAssist(spec)
}
