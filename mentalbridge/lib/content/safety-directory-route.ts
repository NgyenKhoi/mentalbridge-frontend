import 'server-only'

import type { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import { RequestBodyError } from '@/lib/auth/request-body'
import { isSameOrigin } from '@/lib/auth/same-origin'
import { zodViolations } from './admin-input'
import {
  authenticatedContentAdmin,
  carryContentSession,
  contentAuthenticationFailure,
} from './authenticated-admin'
import { contentErrorResponse, localProblem } from './bff-response'
import { isResourceId } from './content-validation'

// Same-origin check for mutations, ADMIN guard, session carry and error mapping shared by the four directory routes.
export async function safetyDirectoryAdminRoute(
  request: NextRequest,
  run: (context: {
    accessToken: string
    correlationId: string
  }) => Promise<NextResponse>,
) {
  const correlationId = correlationIdFrom(request)
  if (request.method !== 'GET' && !isSameOrigin(request)) {
    return localProblem(
      403,
      'FORBIDDEN',
      'Hãy thao tác từ trang quản trị.',
      correlationId,
    )
  }
  let admin: Awaited<ReturnType<typeof authenticatedContentAdmin>>
  try {
    admin = await authenticatedContentAdmin(request, correlationId)
  } catch (error) {
    return contentAuthenticationFailure(error, correlationId)
  }
  try {
    return carryContentSession(
      await run({ accessToken: admin.accessToken, correlationId }),
      admin,
    )
  } catch (error) {
    if (error instanceof z.ZodError) {
      return carryContentSession(
        localProblem(
          422,
          'VALIDATION_ERROR',
          'Request validation failed.',
          correlationId,
          zodViolations(error),
        ),
        admin,
      )
    }
    if (error instanceof RequestBodyError) {
      return carryContentSession(
        localProblem(
          error.status,
          error.code,
          error.message,
          correlationId,
          error.violations,
        ),
        admin,
      )
    }
    return carryContentSession(
      contentErrorResponse(error, correlationId),
      admin,
    )
  }
}

// The entry id and `version` query shared by the entry routes; null means 400.
export function entryTarget(entryId: string, searchParams: URLSearchParams) {
  const raw = searchParams.get('version')
  const version = raw !== null && /^\d+$/.test(raw) ? Number(raw) : NaN
  return isResourceId(entryId) && Number.isSafeInteger(version)
    ? { entryId, version }
    : null
}

export function invalidTarget(correlationId: string) {
  return localProblem(
    400,
    'VALIDATION_FAILED',
    'A valid entry id and version are required.',
    correlationId,
  )
}
