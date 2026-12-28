// @vitest-environment node

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_COOKIE_NAME } from '@/lib/auth/session-cookies'

const consultationMocks = vi.hoisted(() => ({ uploadCredential: vi.fn() }))
vi.mock('@/lib/consultation/consultation-client', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/lib/consultation/consultation-client')
  >()),
  consultationClient: consultationMocks,
}))
vi.mock('@/lib/auth/session-service', () => ({
  RefreshFailedError: class RefreshFailedError extends Error {},
  resolveSession: vi.fn().mockResolvedValue({
    account: {
      accountId: 'specialist',
      status: 'ACTIVE',
      roles: ['SPECIALIST'],
      emailVerified: true,
    },
  }),
  ensureRole: vi.fn(),
}))

import { POST } from './route'

function upload(body: BodyInit, contentType: string) {
  return POST(
    new NextRequest(
      'http://localhost/api/consultation/specialist-profile/documents',
      {
        method: 'POST',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=access-token`,
          'content-type': contentType,
        },
        body,
        duplex: 'half',
      } as ConstructorParameters<typeof NextRequest>[1],
    ),
  )
}

describe('POST /api/consultation/specialist-profile/documents', () => {
  beforeEach(() => {
    consultationMocks.uploadCredential.mockReset()
    consultationMocks.uploadCredential.mockResolvedValue({
      data: { id: 'document' },
      etag: null,
    })
  })

  it('stops reading a chunked oversize upload with 413', async () => {
    let cancelled = false
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024 * 1024
        controller.enqueue(new Uint8Array(1024 * 1024))
        if (sent > 40 * 1024 * 1024) controller.close()
      },
      cancel() {
        cancelled = true
      },
    })

    const response = await upload(body, 'multipart/form-data; boundary=x')

    expect(response.status).toBe(413)
    expect(cancelled).toBe(true)
    expect(sent).toBeLessThan(20 * 1024 * 1024)
    expect(consultationMocks.uploadCredential).not.toHaveBeenCalled()
  })

  it('rejects a malformed multipart body with 400', async () => {
    const response = await upload(
      'not a multipart body',
      'multipart/form-data; boundary=x',
    )

    expect(response.status).toBe(400)
    expect(consultationMocks.uploadCredential).not.toHaveBeenCalled()
  })
})
