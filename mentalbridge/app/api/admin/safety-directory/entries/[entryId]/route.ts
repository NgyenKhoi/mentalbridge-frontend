import type { NextRequest } from 'next/server'
import {
  SAFETY_DIRECTORY_BODY_LIMIT,
  safetyDirectoryEntrySchema,
} from '@/lib/content/admin-input'
import { readBoundedJson } from '@/lib/auth/request-body'
import { contentSuccessResponse } from '@/lib/content/bff-response'
import { safetyDirectoryAdminClient } from '@/lib/content/content-client'
import {
  entryTarget,
  invalidTarget,
  safetyDirectoryAdminRoute,
} from '@/lib/content/safety-directory-route'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const { entryId } = await params
  return safetyDirectoryAdminRoute(
    request,
    async ({ accessToken, correlationId }) => {
      const target = entryTarget(entryId, request.nextUrl.searchParams)
      if (!target) return invalidTarget(correlationId)
      const body = safetyDirectoryEntrySchema.parse(
        await readBoundedJson(request, SAFETY_DIRECTORY_BODY_LIMIT),
      )
      return contentSuccessResponse(
        await safetyDirectoryAdminClient.update(
          accessToken,
          target.entryId,
          target.version,
          body,
          correlationId,
        ),
        correlationId,
      )
    },
  )
}
