import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import { ConsultationServiceError } from '@/lib/consultation/consultation-client'

const mocks = vi.hoisted(() => ({
  resolveSession: vi.fn(),
  ensureRole: vi.fn(),
  cancelPlanPayment: vi.fn(),
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: mocks.resolveSession,
  ensureRole: mocks.ensureRole,
}))
vi.mock('@/lib/consultation/consultation-client', async (original) => ({
  ...(await original<
    typeof import('@/lib/consultation/consultation-client')
  >()),
  consultationClient: mocks,
}))

import { POST } from './route'

const id = '62200000-0000-4000-8000-000000000004'
const request = () =>
  new NextRequest(
    `http://localhost/api/consultation/payments/${id}/cancellation`,
    {
      method: 'POST',
      headers: { cookie: 'mentalbridge_access=old-token' },
    },
  )
const params = (paymentId = id) => ({ params: Promise.resolve({ paymentId }) })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.resolveSession.mockResolvedValue({
    account: { roles: ['USER'], status: 'ACTIVE' },
    rotatedTokens: {
      accessToken: 'rotated-test-token',
      refreshToken: 'rotated-test-refresh',
      expiresIn: 300,
      refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  })
  mocks.cancelPlanPayment.mockResolvedValue({ data: { paymentId: id } })
})

it('cancels only the authenticated owner payment and forwards the rotated credential', async () => {
  const response = await POST(request(), params())
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(response.cookies.get('mentalbridge_access')?.value).toBe(
    'rotated-test-token',
  )
  expect(mocks.ensureRole).toHaveBeenCalledWith(expect.anything(), ['USER'])
  expect(mocks.cancelPlanPayment).toHaveBeenCalledWith(
    'rotated-test-token',
    expect.any(String),
    id,
  )
})

it('rejects a malformed payment id before the backend', async () => {
  const response = await POST(request(), params('not-a-payment'))
  expect(response.status).toBe(400)
  expect(mocks.cancelPlanPayment).not.toHaveBeenCalled()
})

it('rejects unauthenticated and unauthorised commands before the backend', async () => {
  mocks.resolveSession.mockRejectedValueOnce(
    new ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'Expired.' }),
  )
  expect((await POST(request(), params())).status).toBe(401)
  mocks.ensureRole.mockImplementationOnce(() => {
    throw new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Not allowed.',
    })
  })
  expect((await POST(request(), params())).status).toBe(403)
  expect(mocks.cancelPlanPayment).not.toHaveBeenCalled()
})

it('preserves the cancel-unavailable conflict and owner not-found codes', async () => {
  mocks.cancelPlanPayment.mockRejectedValueOnce(
    new ConsultationServiceError(409, 'PAYMENT_CANCEL_UNAVAILABLE', 'Busy.'),
  )
  const conflict = await POST(request(), params())
  expect(conflict.status).toBe(409)
  expect(await conflict.json()).toMatchObject({
    code: 'PAYMENT_CANCEL_UNAVAILABLE',
  })
  mocks.cancelPlanPayment.mockRejectedValueOnce(
    new ConsultationServiceError(404, 'PAYMENT_NOT_FOUND', 'Not found.'),
  )
  expect((await POST(request(), params())).status).toBe(404)
})
