const REPORTS_PATH = '/api/admin/platform-reports'

export function getPlatformReportCatalogue() {
  return fetch(`${REPORTS_PATH}/catalogue`, { cache: 'no-store' })
}

export function listPlatformReports(cursor?: string) {
  return fetch(
    `${REPORTS_PATH}?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    { cache: 'no-store' },
  )
}

/** `body` is the serialized request the caller also fingerprints its idempotency key on. */
export function createPlatformReport(body: string, idempotencyKey: string) {
  return fetch(REPORTS_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body,
  })
}

export function retryPlatformReport(reportId: string, idempotencyKey: string) {
  return fetch(`${REPORTS_PATH}/${reportId}/retries`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

export function downloadPlatformReport(reportId: string) {
  return fetch(`${REPORTS_PATH}/${reportId}/artifact`, { cache: 'no-store' })
}
