// @vitest-environment node

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const consultationMocks = vi.hoisted(() => ({
  uploadDisputeEvidenceImage: vi.fn(),
}))
vi.mock('@/lib/consultation/consultation-client', () => ({
  consultationClient: consultationMocks,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: vi.fn().mockResolvedValue({
    accessToken: 'access-token',
    account: {
      accountId: 'actor',
      status: 'ACTIVE',
      roles: ['USER'],
      emailVerified: true,
    },
  }),
  ensureRole: vi.fn(),
}))

import { POST } from './[appointmentId]/dispute/evidence-images/route'

const appointmentId = '10a7e5d8-7960-42fb-9706-e642f849b78f'
const image = {
  id: '50a7e5d8-7960-42fb-9706-e642f849b78f',
  mediaType: 'image/png',
  fileBytes: 4,
  createdAt: '2099-09-27T04:01:00Z',
  url: null,
  urlExpiresAt: null,
}

function upload(file: File | string, headers: Record<string, string> = {}) {
  const form = new FormData()
  form.set('file', file)
  return POST(
    new NextRequest(
      `http://localhost/api/consultation/appointments/${appointmentId}/dispute/evidence-images`,
      {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'Idempotency-Key': 'dispute-evidence-key-001',
          ...headers,
        },
        body: form,
      },
    ),
    { params: Promise.resolve({ appointmentId }) },
  )
}

const png = () => new File([new Uint8Array(4)], 'a.png', { type: 'image/png' })

describe('dispute evidence image BFF route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    consultationMocks.uploadDisputeEvidenceImage.mockResolvedValue({
      data: image,
      etag: null,
    })
  })

  it('forwards one valid image with its stable key', async () => {
    const response = await upload(png())
    expect(response.status).toBe(201)
    const call = consultationMocks.uploadDisputeEvidenceImage.mock.calls[0]
    expect(call[2]).toBe(appointmentId)
    expect(call[3].get('file')).toBeInstanceOf(File)
    expect(call[4]).toBe('dispute-evidence-key-001')
  })

  it.each([
    ['a GIF', new File([new Uint8Array(4)], 'a.gif', { type: 'image/gif' })],
    [
      'an oversized image',
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', {
        type: 'image/png',
      }),
    ],
    ['a non-file field', 'text'],
  ])('rejects %s before calling Consultation', async (_name, file) => {
    expect((await upload(file)).status).toBe(400)
    expect(consultationMocks.uploadDisputeEvidenceImage).not.toHaveBeenCalled()
  })

  it('rejects a declared body over the limit and a bad key', async () => {
    expect(
      (await upload(png(), { 'content-length': String(7 * 1024 * 1024) }))
        .status,
    ).toBe(413)
    expect((await upload(png(), { 'Idempotency-Key': 'short' })).status).toBe(
      400,
    )
    expect(consultationMocks.uploadDisputeEvidenceImage).not.toHaveBeenCalled()
  })

  it('counts streamed bytes when content-length is absent', async () => {
    const form = new FormData()
    form.set('file', png())
    form.set('extra', new File([new Uint8Array(6 * 1024 * 1024)], 'x.bin'))
    const request = new NextRequest(
      `http://localhost/api/consultation/appointments/${appointmentId}/dispute/evidence-images`,
      {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'Idempotency-Key': 'dispute-evidence-key-001',
        },
        body: form,
      },
    )
    expect(request.headers.has('content-length')).toBe(false)
    const response = await POST(request, {
      params: Promise.resolve({ appointmentId }),
    })
    expect(response.status).toBe(413)
    expect(consultationMocks.uploadDisputeEvidenceImage).not.toHaveBeenCalled()
  })

  it('cancels a chunked oversize stream with 413', async () => {
    let cancelled = false
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024 * 1024
        controller.enqueue(new Uint8Array(1024 * 1024))
      },
      cancel() {
        cancelled = true
      },
    })
    const response = await POST(
      new NextRequest(
        `http://localhost/api/consultation/appointments/${appointmentId}/dispute/evidence-images`,
        {
          method: 'POST',
          headers: {
            cookie: `${ACCESS_COOKIE_NAME}=access-token`,
            'Idempotency-Key': 'dispute-evidence-key-001',
            'content-type': 'multipart/form-data; boundary=x',
          },
          body,
          duplex: 'half',
        } as ConstructorParameters<typeof NextRequest>[1],
      ),
      { params: Promise.resolve({ appointmentId }) },
    )
    expect(response.status).toBe(413)
    expect(cancelled).toBe(true)
    expect(sent).toBeLessThan(20 * 1024 * 1024)
    expect(consultationMocks.uploadDisputeEvidenceImage).not.toHaveBeenCalled()
  })
})
