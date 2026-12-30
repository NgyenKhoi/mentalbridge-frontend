import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { primaryWorkspacePath } from '@/features/auth/model/workspace'
import { ApiError } from '@/lib/api/api-error'
import { correlationIdFrom, RotatedSessionError } from '@/lib/auth/bff-response'
import {
  applySessionCookies,
  clearSessionCookies,
  readSessionCredentials,
} from '@/lib/auth/session-cookies'
import { RefreshFailedError, resolveSession } from '@/lib/auth/session-service'

const RENEWED_PARAM = 'renewed'
const RENEWAL_LOOP_MS = 30_000

// Server Components cannot set cookies, so a page load with only the refresh cookie left renews here.
export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const { next, renewedAt } = samePagePath(request)
  const toLogin = () => {
    const login = new URL('/login', request.url)
    if (next) login.searchParams.set('next', next)
    return NextResponse.redirect(login)
  }
  // A GET that rotates the session must not be triggerable from another site.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return toLogin()
  // A page that comes straight back here did not keep the renewed session, so stop instead of looping.
  if (Date.now() - renewedAt < RENEWAL_LOOP_MS) {
    const response = toLogin()
    clearSessionCookies(response)
    return response
  }

  try {
    const session = await resolveSession(
      readSessionCredentials(request.cookies),
      correlationId,
    )
    const target = new URL(
      next ?? primaryWorkspacePath(session.account.roles) ?? '/login',
      request.url,
    )
    target.searchParams.set(RENEWED_PARAM, String(Date.now()))
    const response = NextResponse.redirect(target)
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
    if (error instanceof RotatedSessionError) {
      applySessionCookies(response, error.rotatedTokens)
    }
    return response
  }
}

function samePagePath(request: NextRequest) {
  const none = { next: null, renewedAt: 0 }
  const next = request.nextUrl.searchParams.get('next')
  if (!next?.startsWith('/')) return none
  const url = new URL(next, request.url)
  if (url.origin !== request.nextUrl.origin) return none
  if (url.pathname.startsWith('/api/')) return none
  const renewedAt = Number(url.searchParams.get(RENEWED_PARAM)) || 0
  url.searchParams.delete(RENEWED_PARAM)
  return { next: `${url.pathname}${url.search}`, renewedAt }
}
