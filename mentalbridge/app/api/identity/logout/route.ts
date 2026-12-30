import type { NextRequest } from 'next/server'

import {
  correlationIdFrom,
  identityErrorResponse,
  RotatedSessionError,
  localProblem,
  noContentResponse,
} from '@/lib/auth/bff-response'
import { identityClient } from '@/lib/auth/identity-client'
import {
  clearSessionCookies,
  readSessionCredentials,
} from '@/lib/auth/session-cookies'
import {
  isDependencyFailure,
  RefreshFailedError,
  renewAccess,
} from '@/lib/auth/session-service'
import type { TokenPair } from '@/features/auth/api/identity-contract'

export async function POST(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const credentials = readSessionCredentials(request.cookies)
  const unconfirmed = () =>
    localProblem(
      401,
      'LOGOUT_REVOCATION_UNCONFIRMED',
      'The local session was cleared, but backend revocation was not confirmed.',
      correlationId,
    )

  let response

  if (!credentials.accessToken && !credentials.refreshToken) {
    response = noContentResponse(correlationId)
  } else {
    let rotatedTokens: TokenPair | undefined
    try {
      const session = await renewAccess(credentials, correlationId)
      rotatedTokens = session.rotatedTokens
      const { accessToken, refreshToken } = session
      if (refreshToken) {
        await identityClient.logout(accessToken, refreshToken, correlationId)
        response = noContentResponse(correlationId)
      } else {
        response = unconfirmed()
      }
    } catch (error) {
      // After rotation the browser must keep the new pair, or nothing can revoke that family later.
      if (rotatedTokens && isDependencyFailure(error)) {
        return identityErrorResponse(
          new RotatedSessionError(error, rotatedTokens),
          correlationId,
        )
      }
      response =
        error instanceof RefreshFailedError
          ? unconfirmed()
          : identityErrorResponse(error, correlationId)
    }
  }

  clearSessionCookies(response)
  return response
}
