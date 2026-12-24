import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const client = vi.hoisted(() => ({ createSession: vi.fn() }))
const session = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
}))

vi.mock('@/lib/companion-state/client', () => ({
  companionStateClient: client,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: session.resolveSession,
  ensureRole: session.ensureRole,
}))

import { POST } from './route'

const account = {
  accountId: '10000000-0000-4000-8000-000000000001',
  status: 'ACTIVE',
  roles: ['USER'],
  emailVerified: true,
}
const body = { localDate: '2026-12-07', before: 8, factors: ['work'] }

const request = (value: unknown = body) =>
  new NextRequest('http://localhost/api/companion-state/sessions', {
    method: 'POST',
    headers: {
      cookie: `${ACCESS_COOKIE_NAME}=access-token`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(value),
  })

describe('/api/companion-state/sessions Route Handler', () => {
  beforeEach(() => {
    client.createSession.mockReset()
    session.resolveSession.mockReset()
    session.ensureRole.mockReset()
    session.resolveSession.mockResolvedValue({ account })
  })

  it('creates a session for the authenticated owner', async () => {
    client.createSession.mockResolvedValue({ id: 'created' })

    const response = await POST(request())

    expect(response.status).toBe(201)
    expect(client.createSession).toHaveBeenCalledWith(
      'access-token',
      body,
      expect.any(String),
    )
  })

  it.each([
    ['vented text', { ...body, text: 'tôi mệt quá' }],
    ['note field', { ...body, note: 'x' }],
    ['level above ten', { ...body, before: 11 }],
    ['fractional level', { ...body, before: 4.5 }],
    [
      'four factors',
      { ...body, factors: ['work', 'study', 'sleep', 'family'] },
    ],
    ['unknown factor', { ...body, factors: ['money'] }],
    ['unknown tool', { ...body, tool: 'RUN' }],
    ['bad date', { ...body, localDate: '07/12/2026' }],
    ['after set at creation', { ...body, after: 3 }],
  ])('rejects %s before calling the service', async (_name, value) => {
    const response = await POST(request(value))

    expect(response.status).toBe(400)
    expect(client.createSession).not.toHaveBeenCalled()
  })

  it('rejects a non-JSON body', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/companion-state/sessions', {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'Content-Type': 'text/plain',
        },
        body: 'tôi mệt',
      }),
    )

    expect(response.status).toBe(415)
    expect(client.createSession).not.toHaveBeenCalled()
  })

  it('maps an upstream failure without its private detail', async () => {
    client.createSession.mockRejectedValue(
      new ApiError({
        message: 'private provider detail',
        code: 'CONFLICT',
        status: 409,
      }),
    )

    const response = await POST(request())

    expect(response.status).toBe(409)
    expect(JSON.stringify(await response.json())).not.toContain(
      'private provider detail',
    )
  })

  it('fails closed when the session has expired', async () => {
    session.resolveSession.mockRejectedValue(
      new ApiError({
        message: 'Authentication required',
        code: 'SESSION_REQUIRED',
        status: 401,
      }),
    )

    expect((await POST(request())).status).toBe(401)
    expect(client.createSession).not.toHaveBeenCalled()
  })
})
