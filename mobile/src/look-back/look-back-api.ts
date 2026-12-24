import type { AxiosInstance } from 'axios'
import { ApiError } from '@/api/api-error'
import { createActivityApi } from '@/analytics/activity-api'
import { randomUUID } from 'expo-crypto'
import { z } from 'zod'
import { createAppointmentApi } from '@/appointments/appointment-api'
import { createEmotionApi } from '@/emotion/emotion-api'
import type { EmotionCheckIn } from '@/emotion/emotion-contract'
import { createReassessmentApi } from '@/reassessment/reassessment-api'
import type {
  ReassessmentSelfReport,
  ReassessmentSelfReportDraft,
} from '@/reassessment/reassessment-contract'
import { createResourceApi } from '@/resources/resource-api'
import { createSupportPlanActionApi } from '@/support-plan/support-plan-action-api'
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
import { activitiesOf, type DayActivity } from './look-back-view'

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

/** Names of the activities a reflection points at; without them a quote still shows under a plain label. */
export async function loadResourceTitles(client: AxiosInstance) {
  const catalogue = await createResourceApi(client).listResources({
    locale: 'vi-VN',
    limit: 100,
  })
  return new Map(catalogue.data.map((item) => [item.id, item.title]))
}

export type DayDetails = Readonly<{
  /** null: the plan could not be read for this day. */
  activities: DayActivity[] | null
  checkIn: EmotionCheckIn | null
}>

/** One request pair per day; the plan's activity titles are read once. */
export function createDayDetailApi(client: AxiosInstance) {
  const plan = createSupportPlanActionApi(client)
  const emotion = createEmotionApi(client)
  let titles: Promise<ReadonlyMap<string, string>> | undefined
  const loadTitles = () =>
    (titles ??= plan.getCurrent().then(
      (current) =>
        new Map(
          current.focuses
            .flatMap((focus) => focus.actions)
            .map((action) => [action.actionId, action.presentation.title]),
        ),
      () => new Map<string, string>(),
    ))
  return async (localDate: string, hasMood: boolean): Promise<DayDetails> => {
    const [occurrences, checkIn] = await Promise.allSettled([
      plan.getOccurrences(localDate, localDate),
      hasMood ? emotion.getCheckIn(localDate) : Promise.resolve(null),
    ])
    return {
      activities:
        occurrences.status === 'fulfilled'
          ? activitiesOf(
              occurrences.value.occurrences,
              localDate,
              await loadTitles(),
            )
          : null,
      checkIn: checkIn.status === 'fulfilled' ? checkIn.value : null,
    }
  }
}

/** The report of the due chặng, if one was written; none yet is normal, so any failure just skips the prefill. */
export const loadCurrentSelfReport = (client: AxiosInstance) =>
  createReassessmentApi(client)
    .getCurrentReport()
    .catch(() => null)

/** Saves the close-step answers: replaces the report of today's window, else writes a new one. */
export async function saveSelfReport(
  client: AxiosInstance,
  report: ReassessmentSelfReport | null,
  draft: ReassessmentSelfReportDraft,
) {
  const api = createReassessmentApi(client)
  // The summary only takes a report of its exact window: today's window is the one the screening will use.
  const context = await api.getContext()
  const sameWindow =
    report !== null &&
    report.currentPeriod.startAt === context.currentPeriod.startAt &&
    report.currentPeriod.endAt === context.currentPeriod.endAt
  return sameWindow
    ? api.replaceReport(report, draft)
    : api.createReport(context, draft, randomUUID())
}
