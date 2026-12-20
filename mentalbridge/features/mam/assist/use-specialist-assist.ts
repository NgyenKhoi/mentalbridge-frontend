'use client'

// /specialists: "Tìm lịch trống giúp bạn nhé?" (Mầm assist v1). Discovery is the server's own (ranked by the screened
// support area when an evaluation exists, never by rating); the write is the page's own booking call after one confirm.
import { getSupportEvaluationHistory } from '@/features/assessment/api/browser-care'
import { appointmentBrowserClient } from '@/features/appointments/api/browser-client'
import { appointmentModalityLabel } from '@/features/appointments/model/appointment-view'
import { specialistDiscoveryBrowserClient } from '@/features/specialist-discovery/api/browser-client'
import { useRef, useState } from 'react'
import { dispatchMamMoment } from '../mam-moments'
import { TASKS_HREF, helpSpec } from './assist-help'
import {
  codeCopy,
  dayBounds,
  flattenSlots,
  ratingLabel,
  rereadSlot,
  slotTimeLabel,
  useAssistSlotFlow,
} from './assist-slot-flow'
import { useAssistGate, usePublishMamAssist } from './mam-assist'

/** `askHelp`: the page's "Nhờ Mầm giúp" button; `askBook`: starts the booking ask (`?mam=book`). Both null while Mầm is hidden. */
export function useSpecialistAssist({
  originatingPlanActionId,
  onBooked,
}: Readonly<{
  originatingPlanActionId?: string | null
  onBooked?: () => void
}> = {}) {
  // undefined: no evaluation (or Care unavailable), the neutral list; null: not read yet.
  const evaluation = useRef<string | undefined | null>(null)
  const [help, setHelp] = useState(false)
  const gate = useAssistGate('specialists')
  const spec = useAssistSlotFlow({
    page: 'specialists',
    enabled: true,
    teaser: 'Gói Plus để Mầm tìm lịch trống và đặt giúp bạn.',
    ask: 'Tìm lịch trống giúp bạn nhé?',
    days: true,
    credits: true,
    confirmLabel: 'Đặt giúp mình',
    load: async (day) => {
      if (evaluation.current === null)
        evaluation.current = await getSupportEvaluationHistory()
          .then((page) => page.items[0]?.supportEvaluationId)
          .catch(() => undefined)
      const { from, to } = dayBounds(day)
      const page = await specialistDiscoveryBrowserClient.list({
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
      { term: 'Đánh giá', detail: ratingLabel(choice.rating) },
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
    commit: async (choice, key) => {
      await rereadSlot(choice)
      const created = await appointmentBrowserClient.request(
        choice.id,
        choice.modality,
        key,
        undefined,
        undefined,
        originatingPlanActionId ?? undefined,
      )
      // Mầm stays with the user while the specialist decides (the booking moment, sit_hug).
      dispatchMamMoment({
        kind: 'booking-requested',
        key: `requested:${created.id}`,
      })
      onBooked?.()
    },
  })
  const later = () => {
    gate.later()
    setHelp(false)
  }
  usePublishMamAssist(
    help && gate.open
      ? helpSpec({
          book: { onClick: () => setHelp(false) },
          tasks: { href: TASKS_HREF },
          onLater: later,
        })
      : spec,
  )
  return {
    askHelp: gate.canAsk
      ? () => {
          gate.reopen()
          setHelp(true)
        }
      : null,
    askBook: gate.canAsk ? gate.reopen : null,
  }
}
