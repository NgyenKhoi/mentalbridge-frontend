// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { readBoundedJson } from './request-body'

describe('readBoundedJson', () => {
  it('stops reading a chunked body once it passes the limit', async () => {
    let cancelled = false
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024
        controller.enqueue(new Uint8Array(1024).fill(32))
        if (sent >= 1024 * 1024) controller.close()
      },
      cancel() {
        cancelled = true
      },
    })
    const request = new Request('http://localhost/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      duplex: 'half',
    } as RequestInit)

    await expect(readBoundedJson(request, 4096)).rejects.toMatchObject({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
    })
    expect(cancelled).toBe(true)
    expect(sent).toBeLessThan(64 * 1024)
  })

  it('reads a JSON body within the limit', async () => {
    const request = new Request('http://localhost/api/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'Xin chào' }),
    })

    await expect(readBoundedJson(request, 4096)).resolves.toEqual({
      text: 'Xin chào',
    })
  })
})
