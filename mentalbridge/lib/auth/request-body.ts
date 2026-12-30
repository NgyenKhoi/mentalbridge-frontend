import 'server-only'

import type { ValidationViolation } from './identity-validation'

const MAX_AUTH_BODY_BYTES = 4_096
// Covers the largest product JSON command (a 5,000-character post) with room to spare.
export const MAX_JSON_BODY_BYTES = 64 * 1024

export class RequestBodyError extends Error {
  readonly status: number
  readonly code: string
  readonly violations?: readonly ValidationViolation[]

  constructor(
    status: number,
    code: string,
    message: string,
    violations?: readonly ValidationViolation[],
  ) {
    super(message)
    this.name = 'RequestBodyError'
    this.status = status
    this.code = code
    this.violations = violations
  }
}

/** Null when the body passes maxBytes; Content-Length may be absent or false, so the bytes read are counted. */
export async function readBoundedBody(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = []
  let total = 0
  const reader = request.body?.getReader()
  for (;;) {
    const next = await reader?.read()
    if (!next || next.done) break
    total += next.value.byteLength
    if (total > maxBytes) {
      await reader?.cancel().catch(() => undefined)
      return null
    }
    chunks.push(next.value)
  }
  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body
}

export async function readBoundedJson(
  request: Request,
  maxBytes = MAX_AUTH_BODY_BYTES,
): Promise<unknown> {
  const contentType = request.headers.get('content-type')?.toLowerCase() ?? ''

  if (!contentType.startsWith('application/json')) {
    throw new RequestBodyError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Content-Type must be application/json.',
    )
  }

  const contentLength = Number(request.headers.get('content-length'))

  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new RequestBodyError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Request body is too large.',
    )
  }

  const body = await readBoundedBody(request, maxBytes)

  if (!body) {
    throw new RequestBodyError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Request body is too large.',
    )
  }

  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown
  } catch {
    throw new RequestBodyError(
      400,
      'INVALID_JSON',
      'Request body must be valid JSON.',
    )
  }
}
