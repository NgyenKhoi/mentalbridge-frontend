import { ApiError } from '@/api/api-error'
import type {
  CredentialStore,
  StoredCredentials,
} from '@/security/credential-store'

import type { IdentityApi } from './identity-api'
import type { AccountDetail, TokenPair } from './identity-contract'
import { createSessionService } from './identity-session-service'

const now = Date.parse('2026-10-05T00:00:00.000Z')
const refreshToken = 'refresh-token-that-is-long-enough-for-the-contract-0001'
const rotatedRefreshToken =
  'refresh-token-that-is-long-enough-for-the-contract-0002'

const tokenPair: TokenPair = {
  accessToken: 'access-token-1',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshToken,
  refreshExpiresAt: '2026-11-04T00:00:00.000Z',
}

const rotatedTokenPair: TokenPair = {
  ...tokenPair,
  accessToken: 'access-token-2',
  refreshToken: rotatedRefreshToken,
}

const userAccount: AccountDetail = {
  accountId: '11111111-1111-4111-8111-111111111111',
  email: 'user@example.com',
  status: 'ACTIVE',
  roles: ['USER'],
  emailVerified: true,
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  version: 2,
}

const activeCredentials: StoredCredentials = {
  accessToken: 'access-token-1',
  accessExpiresAt: '2026-10-05T00:15:00.000Z',
  refreshToken,
  refreshExpiresAt: '2026-11-04T00:00:00.000Z',
}

function createApi(): jest.Mocked<IdentityApi> {
  return {
    getCurrentAccount: jest.fn(),
    login: jest.fn(),
    signInWithGoogle: jest.fn(),
    logout: jest.fn(),
    refresh: jest.fn(),
    registerUser: jest.fn(),
    requestEmailVerification: jest.fn(),
    requestPasswordRecovery: jest.fn(),
    resetPassword: jest.fn(),
    changePassword: jest.fn(),
    verifyEmail: jest.fn(),
  }
}

function createCredentialStore(): jest.Mocked<CredentialStore> {
  return {
    clear: jest.fn(),
    getAccessToken: jest.fn(),
    getCredentials: jest.fn(),
    getRefreshToken: jest.fn(),
    setCredentials: jest.fn(),
    getRotationKey: jest.fn(),
    setRotationKey: jest.fn(),
  }
}

function setup() {
  const api = createApi()
  const credentials = createCredentialStore()
  const service = createSessionService({
    api,
    credentials,
    createIdempotencyKey: () => '22222222-2222-4222-8222-222222222222',
    now: () => now,
  })
  return { api, credentials, service }
}

describe('Identity mobile session lifecycle', () => {
  it('logs in, stores the rotated credential pair, and trusts the current-account response', async () => {
    const { api, credentials, service } = setup()
    api.login.mockResolvedValue(tokenPair)
    api.getCurrentAccount.mockResolvedValue(userAccount)

    await expect(
      service.signIn('user@example.com', 'correct-password'),
    ).resolves.toEqual({
      session: {
        role: 'USER',
        subject: '11111111-1111-4111-8111-111111111111',
      },
      accessExpiresAt: '2026-10-05T00:15:00.000Z',
    })

    expect(api.login).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'correct-password',
    })
    expect(credentials.setCredentials).toHaveBeenCalledWith(activeCredentials)
  })

  it('keeps invalid credentials distinguishable and stores nothing', async () => {
    const { api, credentials, service } = setup()
    api.login.mockRejectedValue(
      new ApiError({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials',
        status: 401,
      }),
    )

    await expect(
      service.signIn('user@example.com', 'wrong-password'),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect(credentials.setCredentials).not.toHaveBeenCalled()
  })

  it('restores an app-restart session only after Identity confirms the account', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue(activeCredentials)
    api.getCurrentAccount.mockResolvedValue(userAccount)

    await expect(service.restore()).resolves.toMatchObject({
      session: { role: 'USER', subject: userAccount.accountId },
    })
    expect(api.refresh).not.toHaveBeenCalled()
  })

  it('refreshes an expiring access credential and persists both rotated tokens', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue({
      ...activeCredentials,
      accessExpiresAt: '2026-10-05T00:00:30.000Z',
    })
    api.refresh.mockResolvedValue(rotatedTokenPair)
    api.getCurrentAccount.mockResolvedValue(userAccount)

    await expect(service.restore()).resolves.toMatchObject({
      session: { role: 'USER', subject: userAccount.accountId },
    })
    expect(api.refresh).toHaveBeenCalledWith(
      refreshToken,
      '22222222-2222-4222-8222-222222222222',
    )
    expect(credentials.setCredentials).toHaveBeenCalledWith({
      ...activeCredentials,
      accessToken: 'access-token-2',
      refreshToken: rotatedRefreshToken,
    })
  })

  it('clears revoked or replayed refresh credentials and fails closed', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue({
      ...activeCredentials,
      accessExpiresAt: '2026-10-05T00:00:30.000Z',
    })
    api.refresh.mockRejectedValue(
      new ApiError({
        code: 'INVALID_SESSION',
        message: 'Session revoked',
        status: 401,
      }),
    )

    await expect(service.restore()).resolves.toBeNull()
    expect(credentials.clear).toHaveBeenCalled()
  })

  it('clears an expired refresh credential without asking Identity to rotate it', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue({
      ...activeCredentials,
      accessExpiresAt: '2026-10-04T23:00:00.000Z',
      refreshExpiresAt: '2026-10-05T00:00:00.000Z',
    })

    await expect(service.restore()).resolves.toBeNull()
    expect(api.refresh).not.toHaveBeenCalled()
    expect(credentials.clear).toHaveBeenCalled()
  })

  it('preserves credentials when Identity is unavailable so restore can be retried', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue(activeCredentials)
    api.getCurrentAccount.mockRejectedValue(
      new ApiError({ code: 'NETWORK_ERROR', message: 'Offline' }),
    )

    await expect(service.restore()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    })
    expect(credentials.clear).not.toHaveBeenCalled()
  })

  it('reuses the same refresh key after a timeout with an unknown outcome', async () => {
    const api = createApi()
    const credentials = createCredentialStore()
    const createIdempotencyKey = jest.fn(() => 'refresh-attempt')
    const service = createSessionService({
      api,
      credentials,
      createIdempotencyKey,
      now: () => now,
    })
    credentials.getCredentials.mockResolvedValue(activeCredentials)
    api.refresh
      .mockRejectedValueOnce(
        new ApiError({ code: 'REQUEST_TIMEOUT', message: 'Timed out' }),
      )
      .mockResolvedValueOnce(rotatedTokenPair)
    api.getCurrentAccount.mockResolvedValue(userAccount)

    await expect(service.refresh()).rejects.toMatchObject({
      code: 'REQUEST_TIMEOUT',
    })
    expect(credentials.clear).not.toHaveBeenCalled()
    await expect(service.refresh()).resolves.toMatchObject({
      session: { role: 'USER' },
    })
    expect(api.refresh.mock.calls).toEqual([
      [refreshToken, 'refresh-attempt'],
      [refreshToken, 'refresh-attempt'],
    ])
    expect(createIdempotencyKey).toHaveBeenCalledTimes(1)
  })

  it('signs in the Identity-confirmed active, verified SPECIALIST without client role selection', async () => {
    const { api, credentials, service } = setup()
    api.login.mockResolvedValue(tokenPair)
    api.getCurrentAccount.mockResolvedValue({
      ...userAccount,
      roles: ['SPECIALIST'],
    })
    await expect(
      service.signIn('specialist@example.com', 'correct-password'),
    ).resolves.toMatchObject({
      session: { role: 'SPECIALIST', subject: userAccount.accountId },
    })
    expect(api.login).toHaveBeenCalledWith({
      email: 'specialist@example.com',
      password: 'correct-password',
    })
    expect(credentials.clear).not.toHaveBeenCalled()
  })

  it('restores and refreshes SPECIALIST only after rechecking Identity account state', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue(activeCredentials)
    api.getCurrentAccount.mockResolvedValue({
      ...userAccount,
      roles: ['SPECIALIST'],
    })
    await expect(service.restore()).resolves.toMatchObject({
      session: { role: 'SPECIALIST' },
    })
    api.refresh.mockResolvedValue(rotatedTokenPair)
    api.logout.mockResolvedValue()
    await expect(service.refresh()).resolves.toMatchObject({
      session: { role: 'SPECIALIST' },
    })
    api.getCurrentAccount.mockResolvedValue({
      ...userAccount,
      roles: ['SPECIALIST'],
      status: 'DISABLED',
    })
    await expect(service.restore()).resolves.toBeNull()
    expect(api.logout).toHaveBeenCalledWith(refreshToken)
    expect(credentials.clear).toHaveBeenCalled()
  })

  it.each([
    { roles: ['ADMIN'] as AccountDetail['roles'] },
    { roles: ['USER', 'SPECIALIST'] as AccountDetail['roles'] },
    { roles: [] as AccountDetail['roles'] },
    { roles: ['SPECIALIST'] as AccountDetail['roles'], emailVerified: false },
    {
      roles: ['SPECIALIST'] as AccountDetail['roles'],
      status: 'DISABLED' as const,
    },
  ])(
    'rejects unsupported/unverified/inactive account %j and revokes the newly issued session',
    async (override) => {
      const { api, credentials, service } = setup()
      api.login.mockResolvedValue(tokenPair)
      api.logout.mockResolvedValue()
      api.getCurrentAccount.mockResolvedValue({
        ...userAccount,
        ...override,
      })

      await expect(
        service.signIn('specialist@example.com', 'correct-password'),
      ).rejects.toMatchObject({ code: 'INVALID_SESSION_ACCOUNT' })
      expect(api.logout).toHaveBeenCalledWith(refreshToken)
      expect(credentials.clear).toHaveBeenCalled()
    },
  )

  it('invokes server logout and clears local credentials', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue(activeCredentials)

    await service.logout()

    expect(api.logout).toHaveBeenCalledWith(refreshToken)
    expect(credentials.clear).toHaveBeenCalled()
  })

  it('still clears local credentials when the logout dependency is unavailable', async () => {
    const { api, credentials, service } = setup()
    credentials.getCredentials.mockResolvedValue(activeCredentials)
    api.logout.mockRejectedValue(
      new ApiError({ code: 'NETWORK_ERROR', message: 'Offline' }),
    )

    await expect(service.logout()).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    })
    expect(credentials.clear).toHaveBeenCalled()
  })

  it('registers only the USER actor allowed by this story', async () => {
    const { api, service } = setup()

    await service.registerUser(
      'user@example.com',
      'correct-password',
      '33333333-3333-4333-8333-333333333333',
    )

    expect(api.registerUser).toHaveBeenCalledWith(
      {
        actorType: 'USER',
        email: 'user@example.com',
        password: 'correct-password',
      },
      '33333333-3333-4333-8333-333333333333',
    )
  })

  it('forwards recovery and reset through the frozen Identity contracts', async () => {
    const { api, service } = setup()

    await service.requestPasswordRecovery('user@example.com')
    await service.resetPassword(
      'password-reset-challenge-that-is-long-enough',
      'new-correct-password',
    )

    expect(api.requestPasswordRecovery).toHaveBeenCalledWith('user@example.com')
    expect(api.resetPassword).toHaveBeenCalledWith({
      challenge: 'password-reset-challenge-that-is-long-enough',
      newPassword: 'new-correct-password',
    })
  })

  it('clears local credentials only after a password change succeeds', async () => {
    const { api, credentials, service } = setup()

    await service.changePassword('correct-password', 'new-correct-password')

    expect(api.changePassword).toHaveBeenCalledWith({
      currentPassword: 'correct-password',
      newPassword: 'new-correct-password',
    })
    expect(credentials.clear).toHaveBeenCalledTimes(1)

    api.changePassword.mockRejectedValue(
      new ApiError({
        code: 'INVALID_CREDENTIALS',
        message: 'Wrong current password',
        status: 401,
      }),
    )
    credentials.clear.mockClear()

    await expect(
      service.changePassword('wrong-password', 'another-correct-password'),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect(credentials.clear).not.toHaveBeenCalled()
  })

  it('runs the before-clear hook after the password change and before clearing credentials', async () => {
    const { api, credentials, service } = setup()
    const order: string[] = []
    api.changePassword.mockImplementation(async () => {
      order.push('changed')
    })
    credentials.clear.mockImplementation(async () => {
      order.push('cleared')
    })

    await service.changePassword(
      'correct-password',
      'new-password',
      async () => {
        order.push('hook')
      },
    )

    expect(order).toEqual(['changed', 'hook', 'cleared'])
  })

  it('a new service instance reuses the stored key for the same refresh token', async () => {
    let stored: StoredCredentials | null = activeCredentials
    let rotation: { token: string; key: string } | null = null
    const credentials: CredentialStore = {
      clear: async () => {
        stored = null
        rotation = null
      },
      getAccessToken: async () => stored?.accessToken ?? null,
      getRefreshToken: async () => stored?.refreshToken ?? null,
      getCredentials: async () => stored,
      setCredentials: async (value) => {
        stored = value
        rotation = null
      },
      getRotationKey: async (token) =>
        rotation?.token === token ? rotation.key : null,
      setRotationKey: async (token, key) => {
        rotation = { token, key }
      },
    }
    const api = createApi()
    api.refresh
      .mockRejectedValueOnce(
        new ApiError({ code: 'REQUEST_TIMEOUT', message: 'Timed out' }),
      )
      .mockResolvedValueOnce(rotatedTokenPair)
    api.getCurrentAccount.mockResolvedValue(userAccount)
    const killed = createSessionService({
      api,
      credentials,
      createIdempotencyKey: () => 'k1',
      now: () => now,
    })
    await expect(killed.refresh()).rejects.toMatchObject({
      code: 'REQUEST_TIMEOUT',
    })

    const restarted = createSessionService({
      api,
      credentials,
      createIdempotencyKey: () => 'k2',
      now: () => now,
    })
    await expect(restarted.refresh()).resolves.toMatchObject({
      session: { role: 'USER' },
    })
    expect(api.refresh.mock.calls).toEqual([
      [refreshToken, 'k1'],
      [refreshToken, 'k1'],
    ])
    expect(stored).toMatchObject({ refreshToken: rotatedRefreshToken })
    await expect(
      credentials.getRotationKey(rotatedRefreshToken),
    ).resolves.toBeNull()
  })
})
