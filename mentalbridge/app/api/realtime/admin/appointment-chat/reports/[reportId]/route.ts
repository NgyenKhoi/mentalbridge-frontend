import type { NextRequest } from 'next/server'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import { readBoundedJson, RequestBodyError } from '@/lib/auth/request-body'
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
  validIdempotencyKey,
  validUuid,
} from '@/lib/consultation/consultation-validation'
import {
  RealtimeServiceError,
  realtimeServerClient,
} from '@/lib/realtime/server-client'

type Context =
  RouteContext<'/api/realtime/admin/appointment-chat/reports/[reportId]'>
type Actor = Awaited<ReturnType<typeof authenticatedConsultationActor>>

function failure(error: unknown, correlationId: string, actor: Actor) {
  return carryConsultationSession(
    error instanceof RealtimeServiceError
      ? localProblem(error.status, error.code, error.message, correlationId)
      : localProblem(
          503,
          'REALTIME_UNAVAILABLE',
          'Chưa thể xử lý báo cáo tin nhắn lúc này.',
          correlationId,
        ),
    actor,
  )
}

export async function GET(request: NextRequest, context: Context) {
  const correlationId = correlationIdFrom(request)
  const { reportId } = await context.params
  if (!validUuid(reportId))
    return localProblem(
      400,
      'VALIDATION_FAILED',
      'Mã báo cáo không hợp lệ.',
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
        await realtimeServerClient.adminReport(
          actor.accessToken,
          correlationId,
          reportId,
        ),
        correlationId,
      ),
      actor,
    )
  } catch (error) {
    return failure(error, correlationId, actor)
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  const correlationId = correlationIdFrom(request)
  const { reportId } = await context.params
  const idempotencyKey = request.headers.get('Idempotency-Key')
  if (!validUuid(reportId) || !validIdempotencyKey(idempotencyKey))
    return localProblem(
      400,
      'VALIDATION_FAILED',
      'Quyết định xử lý báo cáo không hợp lệ.',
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
    const body = (await readBoundedJson(request, 2048)) as {
      resolution?: unknown
      reason?: unknown
    } | null
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
    if (
      (body?.resolution !== 'NO_ACTION' &&
        body?.resolution !== 'MESSAGE_REMOVED') ||
      reason.length < 1 ||
      reason.length > 500
    )
      return carryConsultationSession(
        localProblem(
          400,
          'VALIDATION_FAILED',
          'Quyết định xử lý báo cáo không hợp lệ.',
          correlationId,
        ),
        actor,
      )
    return carryConsultationSession(
      consultationSuccess(
        await realtimeServerClient.resolveAdminReport(
          actor.accessToken,
          correlationId,
          reportId,
          idempotencyKey,
          { resolution: body.resolution, reason },
        ),
        correlationId,
      ),
      actor,
    )
  } catch (error) {
    if (error instanceof RequestBodyError)
      return carryConsultationSession(
        localProblem(error.status, error.code, error.message, correlationId),
        actor,
      )
    return failure(error, correlationId, actor)
  }
}
