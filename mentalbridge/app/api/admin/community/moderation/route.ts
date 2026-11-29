import type { NextRequest } from 'next/server'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  authenticatedCommunityAdmin,
  carryCommunityAdminSession,
  communityAdminAuthenticationFailure,
} from '@/lib/community/authenticated-admin'
import {
  communityErrorResponse,
  communitySuccessResponse,
} from '@/lib/community/bff-response'
import { communityClient } from '@/lib/community/community-client'

export const dynamic = 'force-dynamic'

// Queue actions go through /api/community/admin/moderation-cases/{id}/actions.
export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  let admin: Awaited<ReturnType<typeof authenticatedCommunityAdmin>>
  try {
    admin = await authenticatedCommunityAdmin(request, correlationId)
  } catch (error) {
    return communityAdminAuthenticationFailure(error, correlationId)
  }
  try {
    const [summary, cases] = await Promise.all([
      communityClient.operationsSummary(admin.accessToken, correlationId),
      communityClient.moderationCases(
        admin.accessToken,
        new URLSearchParams(),
        correlationId,
      ),
    ])
    return carryCommunityAdminSession(
      communitySuccessResponse({ summary, cases }, correlationId),
      admin,
    )
  } catch (error) {
    return carryCommunityAdminSession(
      communityErrorResponse(error, correlationId),
      admin,
    )
  }
}
