const JOURNALS_PATH = '/api/journals'

export function listJournals(cursor?: string) {
  return fetch(
    `${JOURNALS_PATH}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    { cache: 'no-store' },
  )
}

export function getJournal(id: string) {
  return fetch(`${JOURNALS_PATH}/${id}`, { cache: 'no-store' })
}

export function createJournal(payload: unknown, idempotencyKey: string) {
  return fetch(JOURNALS_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  })
}

export function updateJournal(
  id: string,
  currentRevision: number,
  payload: unknown,
  idempotencyKey: string,
) {
  return fetch(`${JOURNALS_PATH}/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'If-Match-Revision': String(currentRevision),
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  })
}

export function deleteJournal(id: string, idempotencyKey: string) {
  return fetch(`${JOURNALS_PATH}/${id}`, {
    method: 'DELETE',
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

export function getAnalysisJob(jobId: string) {
  return fetch(`${JOURNALS_PATH}/analysis-jobs/${encodeURIComponent(jobId)}`, {
    cache: 'no-store',
  })
}

export function requestAnalysisJob(
  journalId: string,
  revision: number,
  idempotencyKey: string,
) {
  return fetch(
    `${JOURNALS_PATH}/${journalId}/revisions/${revision}/analysis-jobs`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey } },
  )
}
