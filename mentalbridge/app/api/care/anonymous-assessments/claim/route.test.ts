import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'
import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'
import {
  ANONYMOUS_SESSION_ID_COOKIE,
  ANONYMOUS_SESSION_TOKEN_COOKIE,
} from '@/lib/care/assessment-cookies'

const careMocks = vi.hoisted(() => ({ claimAnonymousSession: vi.fn() }))
const sessionMocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))

vi.mock('@/lib/care/care-client', () => ({ careClient: careMocks }))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: sessionMocks.resolveSession,
  ensureRole: sessionMocks.ensureRole,
}))

import { POST } from './route'

const sessionId = '11111111-1111-4111-8111-111111111111'

function request(cookies: Record<string, string> = {}) {
  const all = {
    [ACCESS_COOKIE_NAME]: 'identity-access-secret',
    ...cookies,
  }
  return new NextRequest(
    'http://localhost/api/care/anonymous-assessments/claim',
    {
      method: 'POST',
      headers: {
        cookie: Object.entries(all)
          .map(([name, value]) => `${name}=${value}`)
          .join('; '),
      },
    },
  )
}
const anonymous = {
  [ANONYMOUS_SESSION_ID_COOKIE]: sessionId,
  [ANONYMOUS_SESSION_TOKEN_COOKIE]: 'anon-secret',
}
const cleared = (response: Response) =>
  response.headers
    .getSetCookie()
    .some((cookie) => cookie.startsWith(`${ANONYMOUS_SESSION_TOKEN_COOKIE}=;`))
const fail = (status: number, code: string) =>
  new ApiError({ message: code, code, status })

describe('POST /api/care/anonymous-assessments/claim', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: { accountId: crypto.randomUUID(), roles: ['USER'] },
    })
  })

  it('answers 410 without calling Care when the session cookies are gone or malformed', async () => {
    const cases: Record<string, string>[] = [
      {},
      {
        [ANONYMOUS_SESSION_ID_COOKIE]: 'not-a-uuid',
        [ANONYMOUS_SESSION_TOKEN_COOKIE]: 'x',
      },
      { [ANONYMOUS_SESSION_ID_COOKIE]: sessionId },
    ]
    for (const cookies of cases) {
      const response = await POST(request(cookies))
      expect(response.status).toBe(410)
    }
    expect(careMocks.claimAnonymousSession).not.toHaveBeenCalled()
  })

  it('forwards the bearer, session id and token from the cookies, and clears them once claimed', async () => {
    careMocks.claimAnonymousSession.mockResolvedValue({
      status: 'CLAIMED',
      profileExists: true,
      assessments: [],
    })
    const response = await POST(request(anonymous))

    expect(response.status).toBe(200)
    expect(careMocks.claimAnonymousSession).toHaveBeenCalledWith(
      'identity-access-secret',
      sessionId,
      'anon-secret',
      expect.any(String),
    )
    expect(cleared(response)).toBe(true)
  })

  it('keeps the session when the profile is still missing', async () => {
    careMocks.claimAnonymousSession.mockResolvedValue({
      status: 'PROFILE_REQUIRED',
      profileExists: false,
      assessments: [],
    })
    const response = await POST(request(anonymous))

    expect(response.status).toBe(200)
    expect(cleared(response)).toBe(false)
  })

  it.each([
    [410, 'ANONYMOUS_SESSION_EXPIRED'],
    [409, 'ANONYMOUS_SESSION_ALREADY_CLAIMED'],
    [409, 'ANONYMOUS_SESSION_EMPTY'],
    [401, 'INVALID_ANONYMOUS_SESSION'],
  ])('clears the session on %s %s', async (status, code) => {
    careMocks.claimAnonymousSession.mockRejectedValue(fail(status, code))
    const response = await POST(request(anonymous))

    expect(response.status).toBe(status)
    expect(cleared(response)).toBe(true)
  })

  it('keeps the session while another screening is in progress', async () => {
    careMocks.claimAnonymousSession.mockRejectedValue(
      fail(409, 'SCREENING_EPISODE_IN_PROGRESS'),
    )
    const response = await POST(request(anonymous))

    expect(response.status).toBe(409)
    expect(cleared(response)).toBe(false)
  })

  it('rejects a request without a signed-in account before touching Care', async () => {
    sessionMocks.resolveSession.mockRejectedValue(fail(401, 'UNAUTHENTICATED'))
    const response = await POST(request(anonymous))

    expect(response.status).toBe(401)
    expect(careMocks.claimAnonymousSession).not.toHaveBeenCalled()
  })
})
