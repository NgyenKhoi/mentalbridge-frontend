import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const careMocks = vi.hoisted(() => ({
  currentScreeningEpisode: vi.fn(),
  currentSupportPlanDraft: vi.fn(),
}))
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

import { GET } from './route'

function request() {
  return new NextRequest('http://localhost/api/care/support-plans', {
    method: 'GET',
    headers: { cookie: `${ACCESS_COOKIE_NAME}=identity-access-secret` },
  })
}

describe('/api/care/support-plans', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: {
        accountId: '40000000-0000-4000-8000-000000000372',
        status: 'ACTIVE',
        roles: ['USER'],
        emailVerified: true,
      },
    })
  })

  it('reloads the persisted current draft without creating dependencies', async () => {
    careMocks.currentSupportPlanDraft.mockResolvedValue({
      supportPlanId: '50000000-0000-4000-8000-000000000372',
    })
    const response = await GET(request())
    expect(response.status).toBe(200)
    expect(careMocks.currentSupportPlanDraft).toHaveBeenCalledWith(
      'identity-access-secret',
      expect.any(String),
    )
    expect(careMocks.currentScreeningEpisode).not.toHaveBeenCalled()
  })
})
