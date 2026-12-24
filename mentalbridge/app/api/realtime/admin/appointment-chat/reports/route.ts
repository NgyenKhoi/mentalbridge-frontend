import type { NextRequest } from 'next/server'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  authenticatedConsultationActor,
  carryConsultationSession,
  consultationAuthenticationFailure,
} from '@/lib/consultation/authenticated-actor'
import {
  consultationSuccess,
  localProblem,
} from '@/lib/consultation/bff-response'
import {
  RealtimeServiceError,
  realtimeServerClient,
} from '@/lib/realtime/server-client'

export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const params = new URL(request.url).searchParams
  const state = params.get('state') ?? 'OPEN'
  const limit = Number(params.get('limit') ?? 50)
  if (
    (state !== 'OPEN' && state !== 'RESOLVED') ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    return localProblem(
      400,
      'VALIDATION_FAILED',
      'Bộ lọc báo cáo tin nhắn không hợp lệ.',
      correlationId,
    )
  let actor
  try {
    actor = await authenticatedConsultationActor(request, correlationId, [
      'ADMIN',
    ])
  } catch (error) {
    return consultationAuthenticationFailure(error, correlationId)
  }
  try {
    return carryConsultationSession(
      consultationSuccess(
        await realtimeServerClient.adminReports(
          actor.accessToken,
          correlationId,
          state,
          limit,
        ),
        correlationId,
      ),
      actor,
    )
  } catch (error) {
    return carryConsultationSession(
      error instanceof RealtimeServiceError
        ? localProblem(error.status, error.code, error.message, correlationId)
        : localProblem(
            503,
            'REALTIME_UNAVAILABLE',
            'Chưa thể tải báo cáo tin nhắn lúc này.',
            correlationId,
          ),
      actor,
    )
  }
}
