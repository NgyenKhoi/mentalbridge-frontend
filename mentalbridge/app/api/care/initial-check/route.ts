import type { NextRequest } from 'next/server'

import { readInitialCheckState } from '@/features/initial-check/server/initial-check-state'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  authenticatedCareUser,
  careAuthenticationFailure,
  carryCareSession,
} from '@/lib/care/authenticated-user'
import { careErrorResponse, careSuccessResponse } from '@/lib/care/bff-response'

export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const purpose =
    request.nextUrl.searchParams.get('purpose') === 'REASSESSMENT'
      ? ('REASSESSMENT' as const)
      : ('INITIAL_CHECK' as const)
  let user: Awaited<ReturnType<typeof authenticatedCareUser>>

  try {
    user = await authenticatedCareUser(request, correlationId)
  } catch (error) {
    return careAuthenticationFailure(error, correlationId)
  }

  try {
    const state = await readInitialCheckState(
      user.accessToken,
      purpose,
      correlationId,
    )
    return carryCareSession(careSuccessResponse(state, correlationId), user)
  } catch (error) {
    return carryCareSession(careErrorResponse(error, correlationId), user)
  }
}
