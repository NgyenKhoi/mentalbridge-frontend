import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  failure: vi.fn(),
  detail: vi.fn(),
  resolve: vi.fn(),
}))
vi.mock('@/lib/consultation/authenticated-actor', () => ({
  authenticatedConsultationActor: mocks.actor,
  carryConsultationSession: (response: Response) => response,
  consultationAuthenticationFailure: mocks.failure,
}))
vi.mock('@/lib/realtime/server-client', () => ({
  realtimeServerClient: {
    adminReport: mocks.detail,
    resolveAdminReport: mocks.resolve,
  },
  RealtimeServiceError: class extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message)
    }
  },
}))
import { GET, PATCH } from './route'

const reportId = '30a7e5d8-7960-42fb-9706-e642f849b78f'
const context = { params: Promise.resolve({ reportId }) } as never
const key = 'a-stable-idempotency-key-1'

function patch(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(
    `https://web.example.test/api/realtime/admin/appointment-chat/reports/${reportId}`,
    {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': key,
        ...headers,
      },
      body: JSON.stringify(body),
    },
  )
}

describe('Admin message report BFF detail and resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.actor.mockResolvedValue({ accessToken: 'identity-bearer' })
    mocks.detail.mockResolvedValue({ reportId })
    mocks.resolve.mockResolvedValue({ reportId, state: 'RESOLVED' })
  })

  it('reads detail for an ADMIN', async () => {
    const response = await GET(
      new NextRequest('https://web.example.test/x'),
      context,
    )
    expect(response.status).toBe(200)
    expect(mocks.actor.mock.calls[0][2]).toEqual(['ADMIN'])
  })

  it('forwards a trimmed reason with the idempotency key', async () => {
    const response = await PATCH(
      patch({ resolution: 'MESSAGE_REMOVED', reason: '  Vi phạm  ' }),
      context,
    )
    expect(response.status).toBe(200)
    expect(mocks.resolve).toHaveBeenCalledWith(
      'identity-bearer',
      expect.any(String),
      reportId,
      key,
      { resolution: 'MESSAGE_REMOVED', reason: 'Vi phạm' },
    )
  })

  it.each([
    ['unknown resolution', { resolution: 'BAN', reason: 'x' }],
    ['blank reason', { resolution: 'NO_ACTION', reason: '   ' }],
    ['long reason', { resolution: 'NO_ACTION', reason: 'x'.repeat(501) }],
  ])('rejects %s', async (_name, body) => {
    expect((await PATCH(patch(body), context)).status).toBe(400)
    expect(mocks.resolve).not.toHaveBeenCalled()
  })

  it('requires an idempotency key', async () => {
    const response = await PATCH(
      patch(
        { resolution: 'NO_ACTION', reason: 'x' },
        { 'idempotency-key': 'short' },
      ),
      context,
    )
    expect(response.status).toBe(400)
    expect(mocks.resolve).not.toHaveBeenCalled()
  })
})
