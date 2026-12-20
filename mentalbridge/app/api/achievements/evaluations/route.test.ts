import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const contentMocks = vi.hoisted(() => ({ evaluate: vi.fn() }))
const sessionMocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))

vi.mock('@/lib/content/content-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/content/content-client')>()),
  contentAchievementClient: contentMocks,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: sessionMocks.resolveSession,
  ensureRole: sessionMocks.ensureRole,
}))

import { POST } from './route'

const request = (cookie = true) =>
  new NextRequest('http://localhost/api/achievements/evaluations', {
    method: 'POST',
    headers: cookie
      ? { cookie: `${ACCESS_COOKIE_NAME}=identity-access-secret` }
      : {},
  })

describe('/api/achievements/evaluations BFF', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: {
        accountId: '10000000-0000-4000-8000-000000000009',
        roles: ['USER'],
      },
    })
  })

  it('forwards the authenticated token and returns the notified count', async () => {
    contentMocks.evaluate.mockResolvedValue({ notified: 2 })
    const response = await POST(request())
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ notified: 2 })
    expect(contentMocks.evaluate).toHaveBeenCalledWith(
      'identity-access-secret',
      expect.any(String),
    )
  })

  it('does not call Content without a session', async () => {
    sessionMocks.resolveSession.mockResolvedValue(null)
    const response = await POST(request(false))
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(contentMocks.evaluate).not.toHaveBeenCalled()
  })
})
