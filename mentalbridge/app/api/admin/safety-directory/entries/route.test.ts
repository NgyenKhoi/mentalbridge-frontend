import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const sessionMocks = vi.hoisted(() => ({ resolveSession: vi.fn() }))
const directory = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  transition: vi.fn(),
}))
vi.mock('@/lib/auth/session-service', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/auth/session-service')>()),
  resolveSession: sessionMocks.resolveSession,
}))
vi.mock('@/lib/content/content-client', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/content/content-client')>()),
  safetyDirectoryAdminClient: directory,
}))

import { GET, POST } from './route'
import { PATCH } from './[entryId]/route'
import { POST as REVIEW } from './[entryId]/review/route'
import { POST as DEACTIVATE } from './[entryId]/deactivate/route'
import { ContentServiceError } from '@/lib/content/content-client'

const ENTRY_ID = '123e4567-e89b-42d3-a456-426614174001'
const entry = {
  directoryEntryId: ENTRY_ID,
  recordVersion: 4,
  name: 'Cơ sở',
}
const body = {
  name: 'Cơ sở',
  type: 'FACILITY',
  phone: '0240000000',
  address: 'Số 1',
  coverage: [
    {
      level: 'PROVINCE',
      provinceCode: '48',
      provinceName: 'Đà Nẵng',
      districtCode: null,
      districtName: null,
    },
  ],
  location: { latitude: 16.0544, longitude: 108.2022 },
  sourceName: 'Nguồn',
  sourceReference: 'https://example.org/nguon',
  sourceRetrievedAt: '2026-12-10T00:00:00+07:00',
}

function request(
  path: string,
  init: {
    method?: string
    json?: unknown
    headers?: Record<string, string>
  } = {},
) {
  return new NextRequest(
    `http://localhost/api/admin/safety-directory/entries${path}`,
    {
      method: init.method ?? 'GET',
      headers: {
        cookie: `${ACCESS_COOKIE_NAME}=access-token`,
        origin: 'http://localhost',
        ...(init.json === undefined
          ? {}
          : { 'content-type': 'application/json' }),
        ...init.headers,
      },
      ...(init.json === undefined ? {} : { body: JSON.stringify(init.json) }),
    },
  )
}
const target = { params: Promise.resolve({ entryId: ENTRY_ID }) }

describe('admin safety directory BFF', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionMocks.resolveSession.mockResolvedValue({
      account: {
        accountId: 'a',
        status: 'ACTIVE',
        roles: ['ADMIN'],
        emailVerified: true,
      },
    })
    for (const fn of Object.values(directory)) fn.mockResolvedValue(entry)
    directory.list.mockResolvedValue([entry])
  })

  it('refuses a non-ADMIN account before calling the content service', async () => {
    sessionMocks.resolveSession.mockResolvedValue({
      account: {
        accountId: 'a',
        status: 'ACTIVE',
        roles: ['USER'],
        emailVerified: true,
      },
    })
    expect((await GET(request(''))).status).toBe(403)
    expect(
      (
        await POST(
          request('', {
            method: 'POST',
            json: body,
            headers: { 'Idempotency-Key': 'k1' },
          }),
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await REVIEW(
          request(`/${ENTRY_ID}/review?version=1`, { method: 'POST' }),
          target,
        )
      ).status,
    ).toBe(403)
    expect(directory.list).not.toHaveBeenCalled()
    expect(directory.create).not.toHaveBeenCalled()
    expect(directory.transition).not.toHaveBeenCalled()
  })

  it.each([
    ['a foreign origin', 'http://untrusted.localhost'],
    ['no origin', ''],
  ])('refuses every mutation from %s', async (_label, origin) => {
    const headers = { origin, 'Idempotency-Key': 'key_1' }
    const responses = await Promise.all([
      POST(request('', { method: 'POST', json: body, headers })),
      PATCH(
        request(`/${ENTRY_ID}?version=4`, {
          method: 'PATCH',
          json: body,
          headers,
        }),
        target,
      ),
      REVIEW(
        request(`/${ENTRY_ID}/review?version=4`, { method: 'POST', headers }),
        target,
      ),
      DEACTIVATE(
        request(`/${ENTRY_ID}/deactivate?version=4`, {
          method: 'POST',
          headers,
        }),
        target,
      ),
    ])
    expect(responses.map((response) => response.status)).toEqual([
      403, 403, 403, 403,
    ])
    expect(sessionMocks.resolveSession).not.toHaveBeenCalled()
    expect(directory.create).not.toHaveBeenCalled()
    expect(directory.update).not.toHaveBeenCalled()
    expect(directory.transition).not.toHaveBeenCalled()
  })

  it('lists with the admin bearer', async () => {
    const response = await GET(request(''))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([entry])
    expect(directory.list).toHaveBeenCalledWith(
      'access-token',
      expect.any(String),
    )
  })

  it('creates with the idempotency key and the location, and requires the key', async () => {
    const missing = await POST(request('', { method: 'POST', json: body }))
    expect(missing.status).toBe(400)

    const response = await POST(
      request('', {
        method: 'POST',
        json: body,
        headers: { 'Idempotency-Key': 'key_1' },
      }),
    )
    expect(response.status).toBe(201)
    expect(directory.create).toHaveBeenCalledWith(
      'access-token',
      body,
      'key_1',
      expect.any(String),
    )
  })

  it.each([
    ['latitude out of range', { location: { latitude: 91, longitude: 0 } }],
    ['half a location', { location: { latitude: 10 } }],
    ['a facility without address', { address: null }],
    [
      'a source that is not http(s)',
      { sourceReference: 'javascript:alert(1)' },
    ],
    ['an unknown field', { active: true }],
  ])('rejects %s with 422 and field violations', async (_label, patch) => {
    const response = await POST(
      request('', {
        method: 'POST',
        json: { ...body, ...patch },
        headers: { 'Idempotency-Key': 'key_1' },
      }),
    )
    expect(response.status).toBe(422)
    expect(directory.create).not.toHaveBeenCalled()
  })

  it('updates with the version from the query', async () => {
    const response = await PATCH(
      request(`/${ENTRY_ID}?version=4`, { method: 'PATCH', json: body }),
      target,
    )
    expect(response.status).toBe(200)
    expect(directory.update).toHaveBeenCalledWith(
      'access-token',
      ENTRY_ID,
      4,
      body,
      expect.any(String),
    )
  })

  it('rejects a missing version or a bad id before calling the content service', async () => {
    expect(
      (
        await PATCH(
          request(`/${ENTRY_ID}`, { method: 'PATCH', json: body }),
          target,
        )
      ).status,
    ).toBe(400)
    expect(
      (
        await REVIEW(request('/nope/review?version=1', { method: 'POST' }), {
          params: Promise.resolve({ entryId: 'nope' }),
        })
      ).status,
    ).toBe(400)
    expect(directory.update).not.toHaveBeenCalled()
    expect(directory.transition).not.toHaveBeenCalled()
  })

  it('forwards review and deactivate with the version', async () => {
    await REVIEW(
      request(`/${ENTRY_ID}/review?version=4`, { method: 'POST' }),
      target,
    )
    expect(directory.transition).toHaveBeenLastCalledWith(
      'review',
      'access-token',
      ENTRY_ID,
      4,
      expect.any(String),
    )
    await DEACTIVATE(
      request(`/${ENTRY_ID}/deactivate?version=4`, { method: 'POST' }),
      target,
    )
    expect(directory.transition).toHaveBeenLastCalledWith(
      'deactivate',
      'access-token',
      ENTRY_ID,
      4,
      expect.any(String),
    )
  })

  it('maps a version conflict from the content service to a 409 problem', async () => {
    directory.transition.mockRejectedValue(
      new ContentServiceError({
        type: 'about:blank',
        title: 'Directory record version or state changed',
        status: 409,
        code: 'DIRECTORY_VERSION_CONFLICT',
      }),
    )
    const response = await REVIEW(
      request(`/${ENTRY_ID}/review?version=3`, { method: 'POST' }),
      target,
    )
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({
      code: 'DIRECTORY_VERSION_CONFLICT',
    })
  })
})
