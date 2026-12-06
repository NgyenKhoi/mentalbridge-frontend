import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const communityMocks = vi.hoisted(() => ({
  operationsSummary: vi.fn(),
  moderationCases: vi.fn(),
}))
const sessionMocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))

vi.mock('@/lib/community/community-client', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/lib/community/community-client')
  >()),
  communityClient: communityMocks,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: sessionMocks.resolveSession,
  ensureRole: sessionMocks.ensureRole,
}))

import { CommunityServiceError } from '@/lib/community/community-client'
import { GET } from './route'

const summary = {
  source: 'COMMUNITY',
  asOf: '2026-11-08T00:00:00Z',
  openModerationCases: 1,
  totalModerationCases: 2,
}

function request() {
  return new NextRequest('http://localhost/api/admin/community/moderation', {
    headers: { cookie: `${ACCESS_COOKIE_NAME}=identity-access-secret` },
  })
}

describe('/api/admin/community/moderation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: { accountId: 'admin-1', roles: ['ADMIN'] },
    })
    communityMocks.operationsSummary.mockResolvedValue(summary)
    communityMocks.moderationCases.mockResolvedValue([])
  })

  it('returns the authoritative summary and queue for ADMIN only', async () => {
    const response = await GET(request())

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ summary, cases: [] })
    expect(sessionMocks.ensureRole).toHaveBeenCalledWith(expect.any(Object), [
      'ADMIN',
    ])
    expect(communityMocks.operationsSummary).toHaveBeenCalledWith(
      'identity-access-secret',
      expect.any(String),
    )
  })

  it('maps a community failure to a problem response without leaking details', async () => {
    communityMocks.moderationCases.mockRejectedValue(
      new CommunityServiceError({
        type: '/problems/community-unavailable',
        title: 'Community is unavailable.',
        status: 503,
        code: 'COMMUNITY_UNAVAILABLE',
      }),
    )
    const response = await GET(request())

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({
      code: 'COMMUNITY_UNAVAILABLE',
    })
  })
})
