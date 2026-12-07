import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const consultationMocks = vi.hoisted(() => ({
  createSpecialistPayout: vi.fn(),
}))
const sessionMocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))
vi.mock('@/lib/consultation/consultation-client', () => ({
  consultationClient: consultationMocks,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: sessionMocks.resolveSession,
  ensureRole: sessionMocks.ensureRole,
}))

import { POST } from './route'

const destinationId = '1e3a8903-3d31-48d0-bf1a-4d81bbcef4b8'

describe('specialist payout BFF', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: {
        accountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
        status: 'ACTIVE',
        roles: ['SPECIALIST'],
        emailVerified: true,
      },
    })
    consultationMocks.createSpecialistPayout.mockResolvedValue({
      data: { currency: 'VND', payouts: [] },
    })
  })

  it('forwards destination identity and the optional amount', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/consultation/specialist/payouts', {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'content-type': 'application/json',
          'Idempotency-Key': 'payout-request-123456',
        },
        body: JSON.stringify({ destinationId }),
      }),
    )
    expect(response.status).toBe(200)
    expect(consultationMocks.createSpecialistPayout).toHaveBeenCalledWith(
      'access-token',
      expect.any(String),
      destinationId,
      'payout-request-123456',
      undefined,
    )
  })

  const post = (body: unknown) =>
    POST(
      new NextRequest('http://localhost/api/consultation/specialist/payouts', {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'content-type': 'application/json',
          'Idempotency-Key': 'payout-request-123456',
        },
        body: JSON.stringify(body),
      }),
    )

  it('forwards a whole-VND amount unchanged', async () => {
    expect((await post({ destinationId, amountVnd: 2000 })).status).toBe(200)
    expect(consultationMocks.createSpecialistPayout).toHaveBeenCalledWith(
      'access-token',
      expect.any(String),
      destinationId,
      'payout-request-123456',
      2000,
    )
  })

  it.each([0, -5, 1.5, '2000', null, Number.MAX_SAFE_INTEGER + 2])(
    'rejects amount %s instead of forwarding it',
    async (amountVnd) => {
      const response = await post({ destinationId, amountVnd })
      expect(response.status).toBe(422)
      expect((await response.json()).violations).toEqual([
        { field: 'amountVnd', code: 'INVALID_VALUE' },
      ])
      expect(consultationMocks.createSpecialistPayout).not.toHaveBeenCalled()
    },
  )

  it('rejects unknown fields', async () => {
    expect(
      (await post({ destinationId, amountVnd: 2000, extra: 1 })).status,
    ).toBe(422)
    expect(consultationMocks.createSpecialistPayout).not.toHaveBeenCalled()
  })
})
