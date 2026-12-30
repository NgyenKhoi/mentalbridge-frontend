import type { NextRequest } from 'next/server'

import {
  correlationIdFrom,
  identityErrorResponse,
  localProblem,
  noContentResponse,
} from '@/lib/auth/bff-response'
import { identityClient } from '@/lib/auth/identity-client'
import { validatePasswordChangeRequest } from '@/lib/auth/identity-validation'
import { readBoundedJson, RequestBodyError } from '@/lib/auth/request-body'
import {
  applySessionCookies,
  clearSessionCookies,
  readSessionCredentials,
} from '@/lib/auth/session-cookies'
import { RefreshFailedError, renewAccess } from '@/lib/auth/session-service'
import type { TokenPair } from '@/features/auth/api/identity-contract'

export async function PUT(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  if (!hasSameOrigin(request)) {
    return localProblem(
      403,
      'FORBIDDEN',
      'Request origin is invalid.',
      correlationId,
    )
  }
  const credentials = readSessionCredentials(request.cookies)
  const sessionRequired = () =>
    localProblem(
      401,
      'SESSION_REQUIRED',
      'Authentication is required.',
      correlationId,
    )
  if (!credentials.accessToken && !credentials.refreshToken)
    return sessionRequired()
  let rotatedTokens: TokenPair | undefined
  try {
    const validation = validatePasswordChangeRequest(
      await readBoundedJson(request),
    )
    if (!validation.success)
      return localProblem(
        400,
        'VALIDATION_FAILED',
        'Request validation failed.',
        correlationId,
        validation.violations,
      )
    const session = await renewAccess(credentials, correlationId)
    rotatedTokens = session.rotatedTokens
    await identityClient.changePassword(
      session.accessToken,
      validation.value,
      correlationId,
    )
    const response = noContentResponse(correlationId)
    clearSessionCookies(response)
    return response
  } catch (error) {
    if (error instanceof RequestBodyError)
      return localProblem(
        error.status,
        error.code,
        error.message,
        correlationId,
        error.violations,
      )
    if (error instanceof RefreshFailedError) {
      const response = sessionRequired()
      clearSessionCookies(response)
      return response
    }
    const response = identityErrorResponse(error, correlationId)
    if (rotatedTokens) applySessionCookies(response, rotatedTokens)
    return response
  }
}

function hasSameOrigin(request: NextRequest) {
  const supplied = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!supplied || !host) return false

  try {
    const origin = new URL(supplied)
    return origin.host === host && origin.protocol === request.nextUrl.protocol
  } catch {
    return false
  }
}
