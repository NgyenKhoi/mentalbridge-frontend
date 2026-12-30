import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { TokenPair } from '@/features/auth/api/identity-contract'
import { ApiError } from '@/lib/api/api-error'
import { RotatedSessionError } from '@/lib/auth/bff-response'
import { REFRESH_COOKIE_NAME } from '@/lib/auth/session-cookies'
import { RefreshFailedError } from '@/lib/auth/session-service'

const session = vi.hoisted(() => ({ resolveSession: vi.fn() }))
vi.mock('@/lib/auth/session-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth/session-service')>()),
  resolveSession: session.resolveSession,
}))

import { GET } from './route'

const rotatedTokens: TokenPair = {
  accessToken: 'new-access',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshToken: 'n'.repeat(43),
  refreshExpiresAt: '2099-09-01T00:00:00Z',
}

function renew(next?: string, headers: Record<string, string> = {}) {
  const url = new URL('https://mentalbridge.test/api/identity/session/renew')
  if (next !== undefined) url.searchParams.set('next', next)
  return GET(
    new NextRequest(url, {
      headers: {
        Cookie: `${REFRESH_COOKIE_NAME}=${'r'.repeat(43)}`,
        ...headers,
      },
    }),
  )
}

function landing(response: Response) {
  const url = new URL(response.headers.get('location') ?? '')
  expect(Number(url.searchParams.get('renewed'))).toBeGreaterThan(0)
  url.searchParams.delete('renewed')
  return url.toString()
}

function cookies(response: Response) {
  return response.headers.get('set-cookie') ?? ''
}

describe('GET /api/identity/session/renew', () => {
  beforeEach(() => {
    session.resolveSession.mockReset()
    session.resolveSession.mockResolvedValue({
      account: {
        accountId: '94464b2b-a7fd-46fd-9310-64ef4eac7de7',
        status: 'ACTIVE',
        roles: ['USER'],
        emailVerified: true,
      },
      rotatedTokens,
    })
  })

  it('rotates the session and returns to the requested page', async () => {
    const response = await renew('/journal?entry=1')

    expect(response.status).toBe(307)
    expect(landing(response)).toBe('https://mentalbridge.test/journal?entry=1')
    expect(cookies(response)).toContain('mentalbridge_access=new-access')
    expect(cookies(response)).toContain(
      `mentalbridge_refresh=${'n'.repeat(43)}`,
    )
  })

  it.each([
    'https://evil.example/journal',
    '//evil.example/journal',
    '/\\evil.example/journal',
    'journal',
    '/api/identity/session/renew',
  ])('returns to the workspace instead of the unsafe path %s', async (next) => {
    const response = await renew(next)

    expect(landing(response)).toBe('https://mentalbridge.test/dashboard')
  })

  it('refuses a cross-site renewal without touching the session', async () => {
    const response = await renew('/journal', { 'sec-fetch-site': 'cross-site' })

    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fjournal',
    )
    expect(cookies(response)).toBe('')
    expect(session.resolveSession).not.toHaveBeenCalled()
  })

  it.each(['same-origin', 'same-site', 'none'])(
    'renews a %s navigation',
    async (site) => {
      const response = await renew('/journal', { 'sec-fetch-site': site })

      expect(landing(response)).toBe('https://mentalbridge.test/journal')
    },
  )

  it('ends a renewal loop at login with the session cleared', async () => {
    const response = await renew(`/journal?renewed=${Date.now() - 1_000}`)

    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fjournal',
    )
    expect(cookies(response).match(/Max-Age=0/g)).toHaveLength(2)
    expect(session.resolveSession).not.toHaveBeenCalled()
  })

  it('renews again when an old marker comes from a bookmark', async () => {
    const response = await renew(`/journal?renewed=${Date.now() - 60_000}`)

    expect(landing(response)).toBe('https://mentalbridge.test/journal')
    expect(session.resolveSession).toHaveBeenCalledTimes(1)
  })

  it('keeps the rotated session when Identity fails after rotating it', async () => {
    session.resolveSession.mockRejectedValueOnce(
      new RotatedSessionError(
        new ApiError({
          message: 'x',
          code: 'IDENTITY_UNAVAILABLE',
          status: 503,
        }),
        rotatedTokens,
      ),
    )

    const response = await renew('/journal')

    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fjournal',
    )
    expect(cookies(response)).toContain(
      `mentalbridge_refresh=${'n'.repeat(43)}`,
    )
  })

  it('sends a rejected session to login and clears it', async () => {
    session.resolveSession.mockRejectedValueOnce(
      new RefreshFailedError(
        new ApiError({ message: 'x', code: 'INVALID_SESSION', status: 401 }),
      ),
    )

    const response = await renew('/journal')

    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fjournal',
    )
    expect(cookies(response).match(/Max-Age=0/g)).toHaveLength(2)
  })

  it('sends an Identity outage to login without ending the session', async () => {
    session.resolveSession.mockRejectedValueOnce(
      new ApiError({ message: 'x', code: 'IDENTITY_UNAVAILABLE', status: 503 }),
    )

    const response = await renew('/journal')

    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fjournal',
    )
    expect(cookies(response)).toBe('')
  })
})
