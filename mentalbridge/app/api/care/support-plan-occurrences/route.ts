import type { NextRequest } from 'next/server'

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
import { isSupportPlanLocalDate } from '@/lib/care/support-plan-action-validation'

export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  let user: Awaited<ReturnType<typeof authenticatedCareUser>>
  try {
    user = await authenticatedCareUser(request, correlationId)
  } catch (error) {
    return careAuthenticationFailure(error, correlationId)
  }

  const from = request.nextUrl.searchParams.get('from')
  const through = request.nextUrl.searchParams.get('through')
  if (!isSupportPlanLocalDate(from) || !isSupportPlanLocalDate(through)) {
    return carryCareSession(
      localProblem(
        400,
        'VALIDATION_FAILED',
        'Valid from and through local dates are required.',
        correlationId,
      ),
      user,
    )
  }

  try {
    return carryCareSession(
      careSuccessResponse(
        await careClient.supportPlanOccurrences(
          user.accessToken,
          from,
          through,
          correlationId,
        ),
        correlationId,
      ),
      user,
    )
  } catch (error) {
    return carryCareSession(careErrorResponse(error, correlationId), user)
  }
}
