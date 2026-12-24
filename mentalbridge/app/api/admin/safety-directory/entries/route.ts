import type { NextRequest } from 'next/server'
import {
  SAFETY_DIRECTORY_BODY_LIMIT,
  safetyDirectoryEntrySchema,
} from '@/lib/content/admin-input'
import { readBoundedJson } from '@/lib/auth/request-body'
import {
  contentSuccessResponse,
  localProblem,
} from '@/lib/content/bff-response'
import { safetyDirectoryAdminClient } from '@/lib/content/content-client'
import { isIdempotencyKey } from '@/lib/content/content-validation'
import { safetyDirectoryAdminRoute } from '@/lib/content/safety-directory-route'

export function GET(request: NextRequest) {
  return safetyDirectoryAdminRoute(
    request,
    async ({ accessToken, correlationId }) =>
      contentSuccessResponse(
        await safetyDirectoryAdminClient.list(accessToken, correlationId),
        correlationId,
      ),
  )
}

export function POST(request: NextRequest) {
  return safetyDirectoryAdminRoute(
    request,
    async ({ accessToken, correlationId }) => {
      const idempotencyKey = request.headers.get('Idempotency-Key')
      if (!isIdempotencyKey(idempotencyKey)) {
        return localProblem(
          400,
          'VALIDATION_FAILED',
          'Request validation failed.',
          correlationId,
          [{ field: 'Idempotency-Key', code: 'INVALID_FORMAT' }],
        )
      }
      const body = safetyDirectoryEntrySchema.parse(
        await readBoundedJson(request, SAFETY_DIRECTORY_BODY_LIMIT),
      )
      return contentSuccessResponse(
        await safetyDirectoryAdminClient.create(
          accessToken,
          body,
          idempotencyKey,
          correlationId,
        ),
        correlationId,
        201,
      )
    },
  )
}
