import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'
import { RotatedSessionError } from '@/lib/auth/bff-response'

import { identityClient } from './identity-client'
import { refreshCoordinator } from './refresh-coordinator'
import {
  ensureRole,
  ensureUsableAccount,
  RefreshFailedError,
  resolveSession,
  type CurrentAccount,
} from './session-service'

vi.mock('./identity-client', () => ({
  identityClient: { getOwnAccount: vi.fn() },
}))
vi.mock('./refresh-coordinator', () => ({
  refreshCoordinator: { refresh: vi.fn() },
}))

const account: CurrentAccount = {
  accountId: '94464b2b-a7fd-46fd-9310-64ef4eac7de7',
  status: 'ACTIVE',
  roles: ['USER'],
  emailVerified: true,
}

describe('ensureRole', () => {
  it('accepts a backend-confirmed role', () => {
    expect(ensureRole(account, ['USER'])).toBe(account)
  })

  it.each(['ADMIN', 'SPECIALIST'] as const)(
    'returns a stable forbidden failure when USER requests %s',
    (role) => {
      expect.assertions(2)

      try {
        ensureRole(account, [role])
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError)
        expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN' })
      }
    },
  )
})

describe('ensureUsableAccount', () => {
  it('rejects inactive and unverified sessions without disclosing account state', () => {
    for (const unusable of [
      { ...account, status: 'DISABLED' as const },
      { ...account, emailVerified: false },
    ]) {
      expect(() => ensureUsableAccount(unusable)).toThrowError(
        expect.objectContaining({ code: 'SESSION_REQUIRED', status: 401 }),
      )
    }
  })
})

describe('resolveSession', () => {
  const expiredAccess = new ApiError({
    message: 'expired',
    code: 'INVALID_TOKEN',
    status: 401,
  })
  const unavailable = new ApiError({
    message: 'down',
    code: 'IDENTITY_UNAVAILABLE',
    status: 503,
  })
  const tokens = {
    accessToken: 'new-access',
    tokenType: 'Bearer',
    expiresIn: 900,
    refreshToken: 'n'.repeat(43),
    refreshExpiresAt: '2099-09-01T00:00:00Z',
  } as const
  const credentials = {
    accessToken: 'old-access',
    refreshToken: 'r'.repeat(43),
  }

  beforeEach(() => {
    vi.mocked(identityClient.getOwnAccount).mockReset()
    vi.mocked(refreshCoordinator.refresh).mockReset()
  })

  it('keeps an Identity outage during refresh as a dependency failure', async () => {
    vi.mocked(identityClient.getOwnAccount).mockRejectedValueOnce(expiredAccess)
    vi.mocked(refreshCoordinator.refresh).mockRejectedValueOnce(unavailable)

    await expect(resolveSession(credentials, 'cid')).rejects.toBe(unavailable)
  })

  it('keeps the rotated pair on an Identity outage during the account read after refresh', async () => {
    vi.mocked(identityClient.getOwnAccount)
      .mockRejectedValueOnce(expiredAccess)
      .mockRejectedValueOnce(unavailable)
    vi.mocked(refreshCoordinator.refresh).mockResolvedValueOnce(tokens)

    const error = await resolveSession(credentials, 'cid').catch((e) => e)
    expect(error).toBeInstanceOf(RotatedSessionError)
    expect(error).toMatchObject({
      status: 503,
      code: 'IDENTITY_UNAVAILABLE',
      rotatedTokens: tokens,
    })
  })

  it('reports a rejected refresh token as a failed refresh', async () => {
    vi.mocked(identityClient.getOwnAccount).mockRejectedValueOnce(expiredAccess)
    vi.mocked(refreshCoordinator.refresh).mockRejectedValueOnce(
      new ApiError({
        message: 'invalid',
        code: 'INVALID_SESSION',
        status: 401,
      }),
    )

    await expect(resolveSession(credentials, 'cid')).rejects.toBeInstanceOf(
      RefreshFailedError,
    )
  })
})
