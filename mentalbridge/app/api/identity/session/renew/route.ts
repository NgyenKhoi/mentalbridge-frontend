import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { primaryWorkspacePath } from '@/features/auth/model/workspace'
import { ApiError } from '@/lib/api/api-error'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  applySessionCookies,
  clearSessionCookies,
  readSessionCredentials,
} from '@/lib/auth/session-cookies'
import { RefreshFailedError, resolveSession } from '@/lib/auth/session-service'

// Server Components cannot set cookies, so a page load with only the refresh cookie left renews here.
export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const next = samePagePath(request)
  const toLogin = () => {
    const login = new URL('/login', request.url)
    if (next) login.searchParams.set('next', next)
    return NextResponse.redirect(login)
  }
  // A GET that rotates the session must not be triggerable from another site.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return toLogin()

  try {
    const session = await resolveSession(
      readSessionCredentials(request.cookies),
      correlationId,
    )
    const response = NextResponse.redirect(
      new URL(
        next ?? primaryWorkspacePath(session.account.roles) ?? '/login',
        request.url,
      ),
    )
    if (session.rotatedTokens) {
      applySessionCookies(response, session.rotatedTokens)
    }
    return response
  } catch (error) {
    const response = toLogin()
    if (
      error instanceof RefreshFailedError ||
      (error instanceof ApiError && error.status === 401)
    ) {
      clearSessionCookies(response)
    }
    return response
  }
}

function samePagePath(request: NextRequest) {
  const next = request.nextUrl.searchParams.get('next')
  if (!next?.startsWith('/')) return null
  const url = new URL(next, request.url)
  if (url.origin !== request.nextUrl.origin) return null
  if (url.pathname.startsWith('/api/')) return null
  return `${url.pathname}${url.search}`
}
