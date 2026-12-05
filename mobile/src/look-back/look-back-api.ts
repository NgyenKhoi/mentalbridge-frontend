import type { AxiosInstance } from 'axios'
import { ApiError } from '@/api/api-error'
import { createActivityApi } from '@/analytics/activity-api'
import { z } from 'zod'
import { createAppointmentApi } from '@/appointments/appointment-api'
import { decode } from '@/parity/contracts'
import { VN_TIMEZONE } from '@/parity/feature-ui'
import {
  buildJourney,
  defaultClosedChapter,
} from './look-back-chapters.generated'
import {
  composeLookBack,
  latestPerInstrument,
  latestScreeningLevels,
  localDateOf,
  windowDays,
} from './look-back-model.generated'

const hidden = (e: unknown) =>
  e instanceof ApiError && (e.status === 403 || e.status === 404)
export function createLookBackApi(client: AxiosInstance, subject: string) {
  return async (signal: AbortSignal, window?: { from: string; to: string }) => {
    const [dashboard, history, companion, appointments, summaries, plan] =
      await Promise.allSettled([
        createActivityApi(client)(90, VN_TIMEZONE, signal),
        client
          .get('/api/v1/assessments', { params: { limit: 20 }, signal })
          .then((r) => decode('assessmentHistory', r.data)),
        client.get('/api/v1/ai-companion/conversations', { signal }).then(
          (r) =>
            z
              .object({
                items: z.array(
                  z.object({
                    conversationId: z.uuid(),
                    title: z.string(),
                    createdAt: z.iso.datetime({ offset: true }),
                    updatedAt: z.iso.datetime({ offset: true }),
                  }),
                ),
              })
              .parse(r.data).items,
        ),
        createAppointmentApi(client, subject).list(),
        client
          .get('/api/v1/reassessment-summaries', {
            params: { limit: 50 },
            signal,
          })
          .then((r) => decode('reassessmentHistory', r.data)),
        client
          .get('/api/v2/support-plans/current', { signal })
          .then((r) => decode('currentPlan', r.data)),
      ])
    if (dashboard.status === 'rejected') throw dashboard.reason
    const latest =
      history.status === 'fulfilled'
        ? latestScreeningLevels(history.value.items)
        : { levels: [], unknown: false }
    let degraded = history.status === 'rejected' || latest.unknown
    const progress = await Promise.allSettled(
      (history.status === 'fulfilled'
        ? latestPerInstrument(history.value.items)
        : []
      ).map((item) =>
        client
          .get(`/api/v1/assessments/${item.assessmentId}/progress`, { signal })
          .then((r) => decode('assessmentProgress', r.data)),
      ),
    )
    for (const result of progress)
      if (
        result.status === 'rejected' &&
        !(
          result.reason instanceof ApiError &&
          result.reason.code === 'INSUFFICIENT_COMPARABLE_DATA'
        )
      )
        degraded = true
    if (companion.status === 'rejected' && !hidden(companion.reason))
      degraded = true
    if (
      appointments.status === 'rejected' ||
      summaries.status === 'rejected' ||
      (plan.status === 'rejected' && !hidden(plan.reason))
    )
      degraded = true
    const journey =
      summaries.status === 'fulfilled'
        ? buildJourney({
            summaries: summaries.value.items,
            dashboard: dashboard.value,
            cycle:
              plan.status === 'fulfilled' ? (plan.value.cycle ?? null) : null,
            timeZone: VN_TIMEZONE,
          })
        : null
    const closed = window
      ? journey?.chapters.find(
          (x) =>
            x.startLocalDate === window.from && x.endLocalDate === window.to,
        )
      : defaultClosedChapter(journey)
    const from =
      window?.from ?? closed?.startLocalDate ?? journey?.running?.startLocalDate
    const to = window?.to ?? closed?.endLocalDate
    if (
      from &&
      (from < dashboard.value.startLocalDate ||
        (to ?? dashboard.value.asOfLocalDate) > dashboard.value.asOfLocalDate)
    )
      throw new Error('WINDOW_UNAVAILABLE')
    const first = windowDays(dashboard.value.daily, from, to)[0]!.localDate
    const last = to ?? dashboard.value.asOfLocalDate
    const completedSessions =
      appointments.status === 'fulfilled'
        ? appointments.value.items.filter((item) => {
            if (item.status !== 'COMPLETED' || !item.sessionEndedAt)
              return false
            const day = localDateOf(item.sessionEndedAt, VN_TIMEZONE)
            return day >= first && day <= last
          }).length
        : null
    return composeLookBack({
      dashboard: dashboard.value,
      conversations: companion.status === 'fulfilled' ? companion.value : null,
      latestLevels: latest.levels,
      completedSessions,
      progress: progress.flatMap((x) =>
        x.status === 'fulfilled' ? [x.value] : [],
      ),
      degraded,
      journey,
      ...(from ? { fromLocalDate: from } : {}),
      ...(to ? { toLocalDate: to } : {}),
      ...(closed ? { chapterScreening: closed.screening } : {}),
    })
  }
}
