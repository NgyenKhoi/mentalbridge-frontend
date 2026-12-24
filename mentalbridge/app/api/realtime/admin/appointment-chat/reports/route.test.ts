import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  failure: vi.fn(),
  reports: vi.fn(),
}))
vi.mock('@/lib/consultation/authenticated-actor', () => ({
  authenticatedConsultationActor: mocks.actor,
  carryConsultationSession: (response: Response) => response,
  consultationAuthenticationFailure: mocks.failure,
}))
vi.mock('@/lib/realtime/server-client', () => ({
  realtimeServerClient: { adminReports: mocks.reports },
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
import { GET } from './route'

const get = (query: string) =>
  new NextRequest(
    `https://web.example.test/api/realtime/admin/appointment-chat/reports${query}`,
  )

describe('Admin message reports BFF list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.actor.mockResolvedValue({ accessToken: 'identity-bearer' })
    mocks.reports.mockResolvedValue({ items: [], count: 0 })
  })

  it('requires the ADMIN role and forwards a bounded query', async () => {
    const response = await GET(get('?state=RESOLVED&limit=20'))
    expect(response.status).toBe(200)
    expect(mocks.actor.mock.calls[0][2]).toEqual(['ADMIN'])
    expect(mocks.reports).toHaveBeenCalledWith(
      'identity-bearer',
      expect.any(String),
      'RESOLVED',
      20,
    )
  })

  it.each(['?state=ALL', '?limit=0', '?limit=101', '?limit=abc'])(
    'rejects %s before calling Realtime',
    async (query) => {
      expect((await GET(get(query))).status).toBe(400)
      expect(mocks.reports).not.toHaveBeenCalled()
    },
  )

  it('does not call Realtime when authentication fails', async () => {
    mocks.actor.mockRejectedValue(new Error('no session'))
    mocks.failure.mockReturnValue(new Response(null, { status: 401 }))
    expect((await GET(get(''))).status).toBe(401)
    expect(mocks.reports).not.toHaveBeenCalled()
  })

  it('maps an unreachable Realtime to 503', async () => {
    mocks.reports.mockRejectedValue(new Error('down'))
    expect((await GET(get(''))).status).toBe(503)
  })
})
