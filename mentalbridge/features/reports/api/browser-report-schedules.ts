import type {
  PlatformReportSchedule,
  PlatformReportScheduleRequest,
} from '@/features/auth/api/identity-contract'
import {
  parseReportSchedule,
  parseReportSchedules,
} from '@/lib/auth/report-schedule-validation'

const SCHEDULES_PATH = '/api/admin/platform-report-schedules'

export class ReportScheduleRequestError extends Error {
  constructor(readonly status: number) {
    super('Report schedule request failed')
    this.name = 'ReportScheduleRequestError'
  }
}

export async function listReportSchedules() {
  const response = await fetch(SCHEDULES_PATH, { cache: 'no-store' })
  if (!response.ok) throw new ReportScheduleRequestError(response.status)
  const parsed = parseReportSchedules(await response.json())
  if (!parsed) throw new ReportScheduleRequestError(502)
  return parsed
}

/** The saved schedule, null when its body cannot be read, undefined after a delete. */
export async function writeReportSchedule(
  method: 'POST' | 'PUT' | 'DELETE',
  body?: PlatformReportScheduleRequest,
  selected?: PlatformReportSchedule,
): Promise<PlatformReportSchedule | null | undefined> {
  const suffix = selected
    ? `/${selected.scheduleId}?expectedVersion=${selected.version}`
    : ''
  const response = await fetch(`${SCHEDULES_PATH}${suffix}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) throw new ReportScheduleRequestError(response.status)
  if (method === 'DELETE') return undefined
  return parseReportSchedule(await response.json())
}
