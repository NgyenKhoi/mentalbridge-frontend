import 'server-only'

import type { NextRequest } from 'next/server'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import { readBoundedJson, RequestBodyError } from '@/lib/auth/request-body'
import {
  authenticatedConsultationActor,
  carryConsultationSession,
  consultationAuthenticationFailure,
} from './authenticated-actor'
import {
  consultationFailure,
  consultationSuccess,
  localProblem,
} from './bff-response'
import { consultationClient } from './consultation-client'
import {
  DISPUTE_EVIDENCE_FILE_HINT,
  DISPUTE_EVIDENCE_MAX_BYTES,
  disputeEvidenceFileProblem,
} from './dispute-evidence'
import {
  ConsultationInputError,
  parseOpenAppointmentDisputeInput,
  validIdempotencyKey,
  validUuid,
} from './consultation-validation'

export async function readParticipantDispute(
  request: NextRequest,
  appointmentId: string,
  role: 'USER' | 'SPECIALIST',
) {
  const correlationId = correlationIdFrom(request)
  let actor
  try {
    actor = await authenticatedConsultationActor(request, correlationId, [role])
  } catch (error) {
    return consultationAuthenticationFailure(error, correlationId)
  }
  if (!validUuid(appointmentId))
    return carryConsultationSession(
      localProblem(
        400,
        'VALIDATION_FAILED',
        'Lịch hẹn không hợp lệ.',
        correlationId,
      ),
      actor,
    )
  try {
    const result = await consultationClient.participantAppointmentDispute(
      actor.accessToken,
      correlationId,
      appointmentId,
      role,
    )
    return carryConsultationSession(
      consultationSuccess(result.data, correlationId, result.etag),
      actor,
    )
  } catch (error) {
    return carryConsultationSession(
      consultationFailure(error, correlationId),
      actor,
    )
  }
}

export async function openParticipantDispute(
  request: NextRequest,
  appointmentId: string,
  role: 'USER' | 'SPECIALIST',
) {
  const correlationId = correlationIdFrom(request)
  let actor
  try {
    actor = await authenticatedConsultationActor(request, correlationId, [role])
  } catch (error) {
    return consultationAuthenticationFailure(error, correlationId)
  }
  const idempotencyKey = request.headers.get('Idempotency-Key')
  if (!validUuid(appointmentId) || !validIdempotencyKey(idempotencyKey))
    return carryConsultationSession(
      localProblem(
        400,
        'VALIDATION_FAILED',
        'Yêu cầu xem xét không hợp lệ.',
        correlationId,
      ),
      actor,
    )
  try {
    const body = parseOpenAppointmentDisputeInput(
      await readBoundedJson(request, 1_024),
    )
    // Only the user may report specialist conduct (contract).
    if (role === 'SPECIALIST' && body.reasonCode === 'SPECIALIST_CONDUCT')
      throw new ConsultationInputError('reasonCode')
    const result = await consultationClient.openAppointmentDispute(
      actor.accessToken,
      correlationId,
      appointmentId,
      role,
      body,
      idempotencyKey,
    )
    return carryConsultationSession(
      consultationSuccess(result.data, correlationId, result.etag),
      actor,
    )
  } catch (error) {
    if (error instanceof RequestBodyError)
      return carryConsultationSession(
        localProblem(error.status, error.code, error.message, correlationId),
        actor,
      )
    if (error instanceof ConsultationInputError)
      return carryConsultationSession(
        localProblem(
          400,
          'VALIDATION_FAILED',
          'Yêu cầu xem xét không hợp lệ.',
          correlationId,
        ),
        actor,
      )
    return carryConsultationSession(
      consultationFailure(error, correlationId),
      actor,
    )
  }
}

export async function uploadDisputeEvidenceImage(
  request: NextRequest,
  appointmentId: string,
) {
  const correlationId = correlationIdFrom(request)
  let actor
  try {
    actor = await authenticatedConsultationActor(request, correlationId, [
      'USER',
    ])
  } catch (error) {
    return consultationAuthenticationFailure(error, correlationId)
  }
  const reject = (status: number, code: string, message: string) =>
    carryConsultationSession(
      localProblem(status, code, message, correlationId),
      actor,
    )
  const idempotencyKey = request.headers.get('Idempotency-Key')
  if (!validUuid(appointmentId) || !validIdempotencyKey(idempotencyKey))
    return reject(400, 'VALIDATION_FAILED', 'Yêu cầu tải ảnh không hợp lệ.')
  const tooLarge = () =>
    reject(
      413,
      'APPOINTMENT_DISPUTE_EVIDENCE_INVALID',
      DISPUTE_EVIDENCE_FILE_HINT,
    )
  const maxBytes = DISPUTE_EVIDENCE_MAX_BYTES + 64 * 1024
  const length = Number(request.headers.get('content-length'))
  if (Number.isFinite(length) && length > maxBytes) return tooLarge()
  try {
    // Content-Length may be absent or false: count the bytes actually read.
    const chunks: Uint8Array[] = []
    let total = 0
    const reader = request.body?.getReader()
    for (;;) {
      const next = await reader?.read()
      if (!next || next.done) break
      total += next.value.byteLength
      if (total > maxBytes) {
        await reader?.cancel().catch(() => undefined)
        return tooLarge()
      }
      chunks.push(next.value)
    }
    const form = await new Response(new Blob(chunks as BlobPart[]), {
      headers: {
        'content-type': request.headers.get('content-type') ?? '',
      },
    })
      .formData()
      .catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File) || disputeEvidenceFileProblem(file))
      return reject(
        400,
        'APPOINTMENT_DISPUTE_EVIDENCE_INVALID',
        DISPUTE_EVIDENCE_FILE_HINT,
      )
    const body = new FormData()
    body.set('file', file)
    const result = await consultationClient.uploadDisputeEvidenceImage(
      actor.accessToken,
      correlationId,
      appointmentId,
      body,
      idempotencyKey,
    )
    return carryConsultationSession(
      consultationSuccess(result.data, correlationId, result.etag, 201),
      actor,
    )
  } catch (error) {
    return carryConsultationSession(
      consultationFailure(error, correlationId),
      actor,
    )
  }
}
