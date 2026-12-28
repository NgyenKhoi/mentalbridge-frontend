import { QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { Button, View } from 'react-native'

import { createQueryClient } from '@/query/query-client'

import type { SessionService } from './identity-session-service'
import { SessionProvider, useSession } from './session-context'
import { useCompanionSessionPreferences } from '@/support-plan-companion/companion-session'
import { guideSynced } from '@/mam/companion-state'

function createSessionService(): jest.Mocked<SessionService> {
  return {
    signIn: jest.fn(),
    signInWithGoogle: jest.fn(),
    restore: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
    registerUser: jest.fn(),
    verifyEmail: jest.fn(),
    requestEmailVerification: jest.fn(),
    requestPasswordRecovery: jest.fn(),
    resetPassword: jest.fn(),
    changePassword: jest.fn(),
  }
}

function SignOutHarness() {
  const { signOut, status } = useSession()
  const { muted, setMuted } = useCompanionSessionPreferences('account-1')

  return (
    <View>
      <Button title={status} onPress={() => void signOut()} />
      <Button
        title={muted ? 'companion-muted' : 'companion-unmuted'}
        onPress={() => setMuted(!muted)}
      />
    </View>
  )
}

function PasswordChangeHarness() {
  const { changePassword, status } = useSession()

  return (
    <Button
      title={status}
      onPress={() =>
        void changePassword('correct-password', 'new-correct-password')
      }
    />
  )
}

describe('automatic session renewal', () => {
  const start = Date.parse('2026-10-05T00:00:00.000Z')
  const expiresAt = new Date(start + 15 * 60_000).toISOString()
  const authenticated = (accessExpiresAt = expiresAt) => ({
    session: { role: 'USER' as const, subject: 'account-1' },
    accessExpiresAt,
  })
  const unavailable = new Error('Identity unavailable')
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  async function mount(service: jest.Mocked<SessionService>) {
    await render(
      <QueryClientProvider client={createQueryClient()}>
        <SessionProvider service={service}>
          <PasswordChangeHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )
    await advance(0)
  }
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(start)
  })
  afterEach(() => jest.useRealTimers())

  it('renews one minute before the access token expires', async () => {
    const service = createSessionService()
    service.restore
      .mockResolvedValueOnce(authenticated())
      .mockResolvedValue(
        authenticated(new Date(start + 29 * 60_000).toISOString()),
      )
    await mount(service)
    expect(service.restore).toHaveBeenCalledTimes(1)
    await advance(14 * 60_000 - 1)
    expect(service.restore).toHaveBeenCalledTimes(1)
    await advance(1)
    expect(service.restore).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole('button', { name: 'authenticated' }),
    ).toBeOnTheScreen()
  })

  it('retries after a dependency failure, then turns unavailable at expiry and recovers', async () => {
    const service = createSessionService()
    service.restore
      .mockResolvedValueOnce(authenticated())
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValue(
        authenticated(new Date(start + 45 * 60_000).toISOString()),
      )
    await mount(service)
    await advance(14 * 60_000)
    expect(service.restore).toHaveBeenCalledTimes(2)
    await advance(15_000)
    expect(service.restore).toHaveBeenCalledTimes(3)
    await advance(45_000)
    expect(
      screen.getByRole('button', { name: 'unavailable' }),
    ).toBeOnTheScreen()
    await advance(15_000)
    expect(
      screen.getByRole('button', { name: 'authenticated' }),
    ).toBeOnTheScreen()
  })

  it('reschedules when renewal returns the same expiry', async () => {
    const service = createSessionService()
    service.restore
      .mockResolvedValueOnce(authenticated())
      .mockResolvedValueOnce(authenticated())
      .mockResolvedValue(
        authenticated(new Date(start + 29 * 60_000).toISOString()),
      )
    await mount(service)
    await advance(14 * 60_000)
    expect(service.restore).toHaveBeenCalledTimes(2)
    await advance(60_000)
    expect(service.restore).toHaveBeenCalledTimes(3)
  })
})

describe('mobile session context', () => {
  it('sign-out clears the companion cache', async () => {
    const service = createSessionService()
    service.logout.mockResolvedValue()
    guideSynced.add('account-1')

    await render(
      <QueryClientProvider client={createQueryClient()}>
        <SessionProvider
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <SignOutHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )
    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
    })
    expect(guideSynced.size).toBe(0)
  })

  it('clears account-scoped server state after logout succeeds', async () => {
    const queryClient = createQueryClient()
    const service = createSessionService()
    service.logout.mockResolvedValue()
    queryClient.setQueryData(['care-profile', 'account-1'], {
      displayName: 'Sensitive profile',
    })

    await render(
      <QueryClientProvider client={queryClient}>
        <SessionProvider
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <SignOutHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )

    await fireEvent.press(
      screen.getByRole('button', { name: 'companion-unmuted' }),
    )
    expect(
      screen.getByRole('button', { name: 'companion-muted' }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(service.logout).toHaveBeenCalledTimes(1)
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
      expect(
        screen.getByRole('button', { name: 'companion-unmuted' }),
      ).toBeOnTheScreen()
    })
  })

  it('clears account-scoped server state when server revocation is unavailable', async () => {
    const queryClient = createQueryClient()
    const service = createSessionService()
    service.logout.mockRejectedValue(new Error('Identity unavailable'))
    queryClient.setQueryData(['care-profile', 'account-1'], {
      displayName: 'Sensitive profile',
    })

    await render(
      <QueryClientProvider client={queryClient}>
        <SessionProvider
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <SignOutHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
    })
  })

  it('runs the before-sign-out hook before logout, and still logs out when it fails', async () => {
    const service = createSessionService()
    service.logout.mockResolvedValue()
    const order: string[] = []
    service.logout.mockImplementation(async () => {
      order.push('logout')
    })
    const beforeSignOut = jest.fn(async () => {
      order.push('hook')
      throw new Error('revoke failed')
    })

    await render(
      <QueryClientProvider client={createQueryClient()}>
        <SessionProvider
          beforeSignOut={beforeSignOut}
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <SignOutHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
    })
    expect(order).toEqual(['hook', 'logout'])
  })

  it('does not wait longer than the bound for a hung before-sign-out hook', async () => {
    jest.useFakeTimers()
    try {
      const service = createSessionService()
      service.logout.mockResolvedValue()

      await render(
        <QueryClientProvider client={createQueryClient()}>
          <SessionProvider
            beforeSignOut={() => new Promise<void>(() => undefined)}
            initialSession={{ role: 'USER', subject: 'account-1' }}
            service={service}
          >
            <SignOutHarness />
          </SessionProvider>
        </QueryClientProvider>,
      )

      await fireEvent.press(
        screen.getByRole('button', { name: 'authenticated' }),
      )
      expect(service.logout).not.toHaveBeenCalled()

      await act(async () => {
        jest.advanceTimersByTime(3_000)
      })
      expect(service.logout).toHaveBeenCalledTimes(1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('clears the authenticated state only after Identity changes the password', async () => {
    const queryClient = createQueryClient()
    const service = createSessionService()
    service.changePassword.mockResolvedValue()
    queryClient.setQueryData(['care-profile', 'account-1'], {
      displayName: 'Sensitive profile',
    })

    await render(
      <QueryClientProvider client={queryClient}>
        <SessionProvider
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <PasswordChangeHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(service.changePassword).toHaveBeenCalledWith(
        'correct-password',
        'new-correct-password',
        expect.any(Function),
      )
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
    })
  })

  it('password change runs the push hook before the credentials are cleared', async () => {
    const service = createSessionService()
    const order: string[] = []
    service.changePassword.mockImplementation(async (_current, _next, hook) => {
      order.push('changed')
      await hook?.()
      order.push('cleared')
    })
    const beforeSignOut = jest.fn(async () => {
      order.push('hook')
    })

    await render(
      <QueryClientProvider client={createQueryClient()}>
        <SessionProvider
          beforeSignOut={beforeSignOut}
          initialSession={{ role: 'USER', subject: 'account-1' }}
          service={service}
        >
          <PasswordChangeHarness />
        </SessionProvider>
      </QueryClientProvider>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'authenticated' }))

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'unauthenticated' }),
      ).toBeOnTheScreen()
    })
    expect(order).toEqual(['changed', 'hook', 'cleared'])
  })
})
