import type { NextRequest } from 'next/server'

import { ApiError } from '@/lib/api/api-error'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  authenticatedCareUser,
  careAuthenticationFailure,
  carryCareSession,
} from '@/lib/care/authenticated-user'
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

// The browser never holds the anonymous token: it stays in the httpOnly cookies set when the session began.
// A signed-in USER calls this only after tapping "Tạo tài khoản để lưu kết quả"; Care never attaches silently.
export async function POST(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  let user: Awaited<ReturnType<typeof authenticatedCareUser>>
  try {
    user = await authenticatedCareUser(request, correlationId)
  } catch (error) {
    return careAuthenticationFailure(error, correlationId)
  }

  const { sessionId, sessionToken } = readAnonymousSession(request.cookies)
  if (!isUuid(sessionId) || !sessionToken) {
    return carryCareSession(
      localProblem(
        410,
        'ANONYMOUS_SESSION_EXPIRED',
        'The anonymous assessment session is no longer available.',
        correlationId,
      ),
      user,
    )
  }

  try {
    const claim = await careClient.claimAnonymousSession(
      user.accessToken,
      sessionId,
      sessionToken,
      correlationId,
    )
    const response = careSuccessResponse(claim, correlationId)
    // PROFILE_REQUIRED saved nothing: keep the session so the claim can run again after the profile exists.
    if (claim.status === 'CLAIMED') clearAnonymousSessionCookies(response)
    return carryCareSession(response, user)
  } catch (error) {
    const response = careErrorResponse(error, correlationId)
    // Claimed, expired, invalid or empty sessions cannot be saved; drop them so the user can redo the check.
    if (
      error instanceof ApiError &&
      [401, 409, 410].includes(error.status ?? 0) &&
      error.code !== 'SCREENING_EPISODE_IN_PROGRESS'
    )
      clearAnonymousSessionCookies(response)
    return carryCareSession(response, user)
  }
}
