import type { NextRequest } from 'next/server'

import { ApiError } from '@/lib/api/api-error'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  careErrorResponse,
  careSuccessResponse,
  localProblem,
} from '@/lib/care/bff-response'
import { careClient } from '@/lib/care/care-client'
import {
  clearAnonymousSessionCookies,
  readAnonymousSession,
} from '@/lib/care/assessment-cookies'
import { isUuid } from '@/lib/care/care-validation'

export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const { sessionId, sessionToken } = readAnonymousSession(request.cookies)
  if (!sessionId || !sessionToken) {
    return localProblem(
      401,
      'ANONYMOUS_SESSION_REQUIRED',
      'An anonymous assessment session is required.',
      correlationId,
    )
  }

  const phq9 = request.nextUrl.searchParams.get('phq9AssessmentId')
  const gad7 = request.nextUrl.searchParams.get('gad7AssessmentId')
  if (!isUuid(phq9) || !isUuid(gad7)) {
    return localProblem(
      400,
      'VALIDATION_FAILED',
      'Request validation failed.',
      correlationId,
    )
  }

  try {
    return careSuccessResponse(
      await careClient.getAnonymousCombinedMeaning(
        sessionId,
        sessionToken,
        [phq9, gad7],
        correlationId,
      ),
      correlationId,
    )
  } catch (error) {
    const response = careErrorResponse(error, correlationId)
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 410)
    )
      clearAnonymousSessionCookies(response)
    return response
  }
}
