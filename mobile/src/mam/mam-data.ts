// Mầm's reads and her one write. Mobile has no same-origin BFF, so what the web `app/api/mam/*` routes compose is
// composed here from the same backend endpoints the screens already use (trajectory: web `app/api/mam/trajectory`).
import type { AxiosInstance } from 'axios'

import { ApiError } from '@/api/api-error'
import { createActivityApi } from '@/analytics/activity-api'
import { createHomeApi } from '@/home/home-api'
import {
  composeLookBack,
  latestPerInstrument,
  latestScreeningLevels,
} from '@/look-back/look-back-model.generated'
import { decode } from '@/parity/contracts'
import { VN_TIMEZONE } from '@/parity/feature-ui'

import type { JournalReply } from './core/companion-contract'
import {
  toMamTrajectoryView,
  type MamTrajectoryView,
} from './core/mam-trajectory-source'

// The backend's own eight-second deadline plus a margin: past it Mầm says her template line.
const JOURNAL_REPLY_WAIT_MS = 9_500

/** 14 local days of check-in level and the latest band status, with no text of the user's own (MB-897). */
export async function readMamTrajectory(
  client: AxiosInstance,
  signal: AbortSignal,
): Promise<MamTrajectoryView> {
  const [dashboard, history] = await Promise.allSettled([
    createActivityApi(client)(30, VN_TIMEZONE, signal),
    client
      .get('/api/v1/assessments', { params: { limit: 20 }, signal })
      .then((response) => decode('assessmentHistory', response.data)),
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
        .then((response) => decode('assessmentProgress', response.data)),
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
  return toMamTrajectoryView(
    composeLookBack({
      dashboard: dashboard.value,
      conversations: null,
      latestLevels: latest.levels,
      progress: progress.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      ),
      degraded,
    }),
    degraded,
  )
}

/** Mầm's reply to the entry just saved (D4); null on any failure, which reads as "use the template". */
export async function readMamJournalReply(
  client: AxiosInstance,
  journalId: string,
): Promise<JournalReply | null> {
  try {
    const { data } = await client.post<JournalReply>(
      '/api/v1/ai-companion/journal-replies',
      { journalId },
      { timeout: JOURNAL_REPLY_WAIT_MS },
    )
    if (data?.delivery === 'GENERATED' && typeof data.text === 'string')
      return data
    return data?.delivery === 'TEMPLATE' ? data : null
  } catch {
    return null
  }
}

export const readMamHomeNextStep = (
  client: AxiosInstance,
  signal?: AbortSignal,
) => createHomeApi(client).getNextStep(VN_TIMEZONE, signal)
