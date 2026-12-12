import type { NextRequest } from 'next/server'

import { correlationIdFrom } from '@/lib/auth/bff-response'
import { readBoundedJson, RequestBodyError } from '@/lib/auth/request-body'
import {
  companionErrorResponse,
  companionSuccessResponse,
  localProblem,
} from '@/lib/companion/bff-response'
import { companionClient } from '@/lib/companion/companion-client'
import {
  authenticatedJournalUser,
  carryJournalSession,
  journalAuthenticationFailure,
} from '@/lib/journal/authenticated-user'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The body `{ journalId }` and nothing else, or null. */
async function journalIdOf(request: NextRequest): Promise<string | null> {
  const body = await readBoundedJson(request, 256)
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    return null
  const keys = Object.keys(body)
  const id = (body as { journalId?: unknown }).journalId
  return keys.length === 1 && typeof id === 'string' && UUID.test(id)
    ? id
    : null
}

// Mầm's two sentences about a hard journal entry the user just saved (D4). journal-ai checks the L2 consent,
// the mood and a crisis cue itself; any TEMPLATE answer means the client shows its own line.
export async function POST(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  let user: Awaited<ReturnType<typeof authenticatedJournalUser>>
  try {
    user = await authenticatedJournalUser(request, correlationId)
  } catch (error) {
    return journalAuthenticationFailure(error, correlationId)
  }
  try {
    const journalId = await journalIdOf(request)
    if (!journalId)
      return carryJournalSession(
        localProblem(
          400,
          'VALIDATION_FAILED',
          'Yêu cầu không hợp lệ.',
          correlationId,
        ),
        user,
      )
    return carryJournalSession(
      companionSuccessResponse(
        await companionClient.journalReply(
          user.accessToken,
          journalId,
          correlationId,
        ),
        correlationId,
      ),
      user,
    )
  } catch (error) {
    if (error instanceof RequestBodyError)
      return carryJournalSession(
        localProblem(
          error.status,
          error.code,
          error.message,
          correlationId,
          error.violations,
        ),
        user,
      )
    return carryJournalSession(
      companionErrorResponse(error, correlationId),
      user,
    )
  }
}
