import type { NextRequest } from 'next/server'

import {
  correlationIdFrom,
  identityErrorResponse,
  localProblem,
  noContentResponse,
} from '@/lib/auth/bff-response'
import { identityClient } from '@/lib/auth/identity-client'
import {
  clearSessionCookies,
  readSessionCredentials,
} from '@/lib/auth/session-cookies'
import { RefreshFailedError, renewAccess } from '@/lib/auth/session-service'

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
    try {
      const { accessToken, refreshToken } = await renewAccess(
        credentials,
        correlationId,
      )
      if (refreshToken) {
        await identityClient.logout(accessToken, refreshToken, correlationId)
        response = noContentResponse(correlationId)
      } else {
        response = unconfirmed()
      }
    } catch (error) {
      response =
        error instanceof RefreshFailedError
          ? unconfirmed()
          : identityErrorResponse(error, correlationId)
    }
  }

  clearSessionCookies(response)
  return response
}
