import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'
import {
  ANONYMOUS_SESSION_ID_COOKIE,
  ANONYMOUS_SESSION_TOKEN_COOKIE,
} from '@/lib/care/assessment-cookies'

const careMocks = vi.hoisted(() => ({ getAnonymousCombinedMeaning: vi.fn() }))

vi.mock('@/lib/care/care-client', () => ({ careClient: careMocks }))

import { GET } from './route'

const sessionId = '10000000-0000-4000-8000-000000000003'
const phq9 = '20000000-0000-4000-8000-000000000001'
const gad7 = '20000000-0000-4000-8000-000000000002'
const sessionToken = `anonymous-${'t'.repeat(43)}`

function request(query: string, withCredentials = true) {
  return new NextRequest(
    `http://localhost/api/care/anonymous-assessments/combined-meaning${query}`,
    {
      headers: withCredentials
        ? {
            cookie: `${ANONYMOUS_SESSION_ID_COOKIE}=${sessionId}; ${ANONYMOUS_SESSION_TOKEN_COOKIE}=${sessionToken}`,
          }
        : {},
    },
  )
}

describe('GET /api/care/anonymous-assessments/combined-meaning', () => {
  beforeEach(() => careMocks.getAnonymousCombinedMeaning.mockReset())

  it('requires the anonymous session cookies', async () => {
    const response = await GET(
      request(`?phq9AssessmentId=${phq9}&gad7AssessmentId=${gad7}`, false),
    )
    expect(response.status).toBe(401)
    expect(careMocks.getAnonymousCombinedMeaning).not.toHaveBeenCalled()
  })

  it('rejects ids that are not UUIDs before calling Care', async () => {
    const response = await GET(
      request(`?phq9AssessmentId=nope&gad7AssessmentId=${gad7}`),
    )
    expect(response.status).toBe(400)
    expect(careMocks.getAnonymousCombinedMeaning).not.toHaveBeenCalled()
  })

  it('reads the pair with the session token and never caches it', async () => {
    const meaning = { baseMeaning: { code: 'X' } }
    careMocks.getAnonymousCombinedMeaning.mockResolvedValue(meaning)

    const response = await GET(
      request(`?phq9AssessmentId=${phq9}&gad7AssessmentId=${gad7}`),
    )

    expect(careMocks.getAnonymousCombinedMeaning).toHaveBeenCalledWith(
      sessionId,
      sessionToken,
      [phq9, gad7],
      expect.any(String),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(await response.json()).toEqual(meaning)
  })

  it('passes the unavailable-meaning problem through and clears an expired session', async () => {
    careMocks.getAnonymousCombinedMeaning.mockRejectedValueOnce(
      new ApiError({
        message: 'x',
        code: 'COMBINED_SCREENING_MEANING_UNAVAILABLE',
        status: 503,
      }),
    )
    const unavailable = await GET(
      request(`?phq9AssessmentId=${phq9}&gad7AssessmentId=${gad7}`),
    )
    expect(unavailable.status).toBe(503)
    expect((await unavailable.json()).code).toBe(
      'COMBINED_SCREENING_MEANING_UNAVAILABLE',
    )

    careMocks.getAnonymousCombinedMeaning.mockRejectedValueOnce(
      new ApiError({
        message: 'x',
        code: 'ANONYMOUS_SESSION_EXPIRED',
        status: 410,
      }),
    )
    const expired = await GET(
      request(`?phq9AssessmentId=${phq9}&gad7AssessmentId=${gad7}`),
    )
    expect(expired.status).toBe(410)
    expect(expired.headers.get('set-cookie')).toContain(
      ANONYMOUS_SESSION_TOKEN_COOKIE,
    )
  })
})
