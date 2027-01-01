import { NextRequest, NextResponse } from 'next/server'

import type { components } from '@/contracts/content.generated'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  ContentServiceError,
  contentPublicClient,
} from '@/lib/content/content-client'

type ResourceSummary = components['schemas']['ResourceSummary']
type ResourceCategory = ResourceSummary['category']

export interface ResourcesResponse {
  items: ResourceSummary[]
  hasMore: boolean
  nextCursor?: string
  unavailable?: boolean
  message?: string
}

interface ErrorResponse {
  type: string
  title: string
  status: number
  code: string
  detail: string
}

const RESOURCE_CATEGORIES = new Set<ResourceCategory>([
  'BREATHING',
  'MEDITATION',
  'ARTICLE',
  'VIDEO',
  'JOURNALING',
  'COMMUNITY',
])
const RESOURCE_LOCALES = new Set(['vi-VN', 'en-US'])
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const UNAVAILABLE_MESSAGE =
  'Tài nguyên hỗ trợ tạm thời không khả dụng. Vui lòng thử lại sau.'

function problemResponse(
  status: number,
  code: string,
  title: string,
  detail: string,
) {
  return NextResponse.json<ErrorResponse>(
    { type: 'about:blank', title, status, code, detail },
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

function malformedResponse(detail: string) {
  return problemResponse(
    502,
    'CONTENT_INVALID_RESPONSE',
    'Malformed Response',
    detail,
  )
}

function validateQuery(searchParams: URLSearchParams): ErrorResponse | null {
  const locale = searchParams.get('locale')
  if (locale && !RESOURCE_LOCALES.has(locale)) {
    return {
      type: 'about:blank',
      title: 'Invalid Request',
      status: 400,
      code: 'INVALID_RESOURCE_LOCALE',
      detail: 'locale must be a supported resource locale',
    }
  }

  const category = searchParams.get('category')
  if (category && !RESOURCE_CATEGORIES.has(category as ResourceCategory)) {
    return {
      type: 'about:blank',
      title: 'Invalid Request',
      status: 400,
      code: 'INVALID_RESOURCE_CATEGORY',
      detail: 'category must be a supported resource category',
    }
  }

  const limit = searchParams.get('limit')
  if (
    limit &&
    (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100)
  ) {
    return {
      type: 'about:blank',
      title: 'Invalid Request',
      status: 400,
      code: 'INVALID_RESOURCE_LIMIT',
      detail: 'limit must be an integer between 1 and 100',
    }
  }

  const cursor = searchParams.get('cursor')
  if (cursor && !UUID_PATTERN.test(cursor)) {
    return {
      type: 'about:blank',
      title: 'Invalid Request',
      status: 400,
      code: 'INVALID_RESOURCE_CURSOR',
      detail: 'cursor must be a valid UUID',
    }
  }

  return null
}

/**
 * BFF route for fetching reviewed resources from Content service.
 * Upstream addresses and error payloads never cross the browser boundary.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const queryError = validateQuery(searchParams)
  if (queryError) {
    return NextResponse.json(queryError, {
      status: queryError.status,
      headers: { 'Content-Type': 'application/problem+json' },
    })
  }

  const category = searchParams.get('category')
  const limit = searchParams.get('limit')
  const cursor = searchParams.get('cursor')
  const acceptLanguage = request.headers.get('accept-language')
  const locale =
    searchParams.get('locale') ??
    (acceptLanguage?.split(',')[0]?.split('-')[0]?.toLowerCase() === 'en'
      ? 'en-US'
      : 'vi-VN')

  const query = new URLSearchParams({ locale })
  if (category) query.set('category', category)
  if (limit) query.set('limit', limit)
  if (cursor) query.set('cursor', cursor)

  try {
    const page = await contentPublicClient.list(
      query,
      correlationIdFrom(request),
    )

    if (page.fallback !== undefined) {
      if (
        page.fallback !== 'unavailable' ||
        page.data.length !== 0 ||
        page.count !== 0
      ) {
        return malformedResponse(
          'Content service returned an invalid fallback response',
        )
      }

      return NextResponse.json<ResourcesResponse>({
        items: [],
        hasMore: false,
        unavailable: true,
        message: UNAVAILABLE_MESSAGE,
      })
    }

    if (
      page.data.some(
        (resource) =>
          resource.status === 'PUBLISHED' && resource.reviewedAt == null,
      )
    ) {
      console.warn(
        '[BFF] Content service returned an unreviewed published resource.',
      )
      return malformedResponse(
        'Content service returned an unreviewed published resource',
      )
    }

    const items = page.data.filter(
      (resource) =>
        resource.status === 'PUBLISHED' && resource.reviewedAt != null,
    )

    return NextResponse.json<ResourcesResponse>({
      items,
      hasMore: page.nextCursor !== undefined,
      ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
    })
  } catch (error) {
    if (error instanceof ContentServiceError) {
      if (error.code === 'CONTENT_MALFORMED_RESPONSE') {
        console.warn('[BFF] Content service returned an invalid catalogue.')
        return malformedResponse('Content service returned an invalid response')
      }
      if (error.code === 'CONTENT_TIMEOUT') {
        return problemResponse(
          504,
          'CONTENT_TIMEOUT',
          'Service Timeout',
          'The resource catalogue did not respond in time.',
        )
      }
      if (error.code !== 'CONTENT_UNAVAILABLE') {
        return problemResponse(
          error.status >= 400 && error.status <= 599 ? error.status : 502,
          'CONTENT_REQUEST_FAILED',
          'Content Request Failed',
          'The resource catalogue could not be loaded.',
        )
      }
    }

    console.error('[BFF] Resource fetch failed.')
    return problemResponse(
      503,
      'CONTENT_UNAVAILABLE',
      'Service Unavailable',
      'The resource catalogue is temporarily unavailable.',
    )
  }
}
