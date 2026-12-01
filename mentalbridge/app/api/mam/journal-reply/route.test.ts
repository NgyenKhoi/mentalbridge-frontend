// @vitest-environment node

import { http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'
import { ApiError } from '@/lib/api/api-error'
import { mockServer } from '@/tests/mocks/server'

const sessionMocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))

vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: sessionMocks.resolveSession,
  ensureRole: sessionMocks.ensureRole,
}))

import { POST } from './route'

const upstream = 'http://journal.test/api/v1/ai-companion/journal-replies'
const journalId = '11111111-1111-4111-8111-111111111111'
const account = {
  accountId: '22222222-2222-4222-8222-222222222222',
  status: 'ACTIVE',
  roles: ['USER'],
  emailVerified: true,
}
const request = (body: unknown) =>
  new NextRequest('http://localhost/api/mam/journal-reply', {
    method: 'POST',
    headers: {
      cookie: `${ACCESS_COOKIE_NAME}=access-token`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })

describe('/api/mam/journal-reply', () => {
  beforeEach(() => {
    vi.stubEnv('JOURNAL_AI_SERVICE_URL', 'http://journal.test')
    sessionMocks.ensureRole.mockReset()
    sessionMocks.resolveSession.mockResolvedValue({ account })
  })
  afterEach(() => vi.unstubAllEnvs())

  it('passes the entry id and returns the generated reply', async () => {
    let sent: unknown
    mockServer.use(
      http.post(upstream, async ({ request: upstreamRequest }) => {
        sent = await upstreamRequest.json()
        return HttpResponse.json({
          delivery: 'GENERATED',
          text: 'Mầm đọc rồi nè. Mầm ở đây với bạn nè.',
        })
      }),
    )
    const response = await POST(request({ journalId }))
    expect(response.status).toBe(200)
    expect(sent).toEqual({ journalId })
    expect(await response.json()).toEqual({
      delivery: 'GENERATED',
      text: 'Mầm đọc rồi nè. Mầm ở đây với bạn nè.',
    })
  })

  it('returns a template answer as is', async () => {
    mockServer.use(
      http.post(upstream, () =>
        HttpResponse.json({ delivery: 'TEMPLATE', reason: 'SAFETY' }),
      ),
    )
    const response = await POST(request({ journalId }))
    expect(await response.json()).toEqual({
      delivery: 'TEMPLATE',
      reason: 'SAFETY',
    })
  })

  it('rejects a body with anything but one entry id', async () => {
    for (const body of [{}, { journalId: 'x' }, { journalId, text: 'a' }])
      expect((await POST(request(body))).status).toBe(400)
  })

  it('treats a malformed upstream answer as an error', async () => {
    mockServer.use(
      http.post(upstream, () => HttpResponse.json({ delivery: 'GENERATED' })),
    )
    expect((await POST(request({ journalId }))).status).toBe(502)
  })

  it.each([
    { delivery: 'GENERATED', text: 'x'.repeat(201) },
    { delivery: 'TEMPLATE', reason: 'UNKNOWN_REASON' },
  ])('rejects an answer outside the provider contract: %j', async (body) => {
    mockServer.use(http.post(upstream, () => HttpResponse.json(body)))
    expect((await POST(request({ journalId }))).status).toBe(502)
  })

  it.each([401, 403])(
    'rejects an unauthorized session before contacting journal-ai: %i',
    async (status) => {
      const upstreamCall = vi.fn()
      mockServer.use(
        http.post(upstream, () => {
          upstreamCall()
          return HttpResponse.json({ delivery: 'TEMPLATE', reason: 'SAFETY' })
        }),
      )
      const error = new ApiError({
        message: 'Denied',
        code: 'ACCESS_DENIED',
        status,
      })
      if (status === 401) sessionMocks.resolveSession.mockRejectedValue(error)
      else
        sessionMocks.ensureRole.mockImplementation(() => {
          throw error
        })
      expect((await POST(request({ journalId }))).status).toBe(status)
      expect(upstreamCall).not.toHaveBeenCalled()
      if (status === 403)
        expect(sessionMocks.ensureRole).toHaveBeenCalledWith(account, ['USER'])
    },
  )
})
