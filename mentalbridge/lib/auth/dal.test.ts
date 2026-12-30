import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'

const mocks = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  headers: new Map<string, string>(),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`)
  }),
  getOwnAccount: vi.fn(),
}))

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}))
vi.mock('next/headers', () => ({
  headers: async () => ({
    get: (name: string) => mocks.headers.get(name) ?? null,
  }),
  cookies: async () => ({
    get: (name: string) =>
      mocks.cookies.has(name) ? { value: mocks.cookies.get(name) } : undefined,
  }),
}))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('./identity-client', () => ({
  identityClient: { getOwnAccount: mocks.getOwnAccount },
}))

import { requireCurrentAccount } from './dal'
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REQUEST_PATH_HEADER,
} from './session-cookies'

describe('requireCurrentAccount', () => {
  beforeEach(() => {
    mocks.cookies.clear()
    mocks.headers.clear()
    mocks.redirect.mockClear()
    mocks.getOwnAccount.mockReset()
  })

  it('renews a session that has only its refresh cookie left', async () => {
    mocks.cookies.set(REFRESH_COOKIE_NAME, 'r'.repeat(43))

    await expect(requireCurrentAccount()).rejects.toThrow(
      'redirect:/api/identity/session/renew',
    )
  })

  it('renews a session whose access token Identity rejects', async () => {
    mocks.cookies.set(ACCESS_COOKIE_NAME, 'expired')
    mocks.cookies.set(REFRESH_COOKIE_NAME, 'r'.repeat(43))
    mocks.getOwnAccount.mockRejectedValueOnce(
      new ApiError({ message: 'x', code: 'INVALID_TOKEN', status: 401 }),
    )

    await expect(requireCurrentAccount()).rejects.toThrow(
      'redirect:/api/identity/session/renew',
    )
  })

  it('keeps the requested page when it renews a rejected access token', async () => {
    mocks.cookies.set(ACCESS_COOKIE_NAME, 'expired')
    mocks.cookies.set(REFRESH_COOKIE_NAME, 'r'.repeat(43))
    mocks.headers.set(REQUEST_PATH_HEADER, '/journal?entry=1')
    mocks.getOwnAccount.mockRejectedValueOnce(
      new ApiError({ message: 'x', code: 'INVALID_TOKEN', status: 401 }),
    )

    await expect(requireCurrentAccount()).rejects.toThrow(
      'redirect:/api/identity/session/renew?next=%2Fjournal%3Fentry%3D1',
    )
  })

  it('sends a caller without any session cookie to login', async () => {
    await expect(requireCurrentAccount()).rejects.toThrow('redirect:/login')
  })
})
