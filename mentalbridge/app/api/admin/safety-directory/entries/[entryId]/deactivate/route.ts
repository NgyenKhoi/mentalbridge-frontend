import type { NextRequest } from 'next/server'
import { contentSuccessResponse } from '@/lib/content/bff-response'
import { safetyDirectoryAdminClient } from '@/lib/content/content-client'
import {
  entryTarget,
  invalidTarget,
  safetyDirectoryAdminRoute,
} from '@/lib/content/safety-directory-route'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const { entryId } = await params
  return safetyDirectoryAdminRoute(
    request,
    async ({ accessToken, correlationId }) => {
      const target = entryTarget(entryId, request.nextUrl.searchParams)
      if (!target) return invalidTarget(correlationId)
      return contentSuccessResponse(
        await safetyDirectoryAdminClient.transition(
          'deactivate',
          accessToken,
          target.entryId,
          target.version,
          correlationId,
        ),
        correlationId,
      )
    },
  )
}
