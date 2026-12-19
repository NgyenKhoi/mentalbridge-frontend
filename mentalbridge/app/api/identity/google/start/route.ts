import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import {
  createGoogleAuthorization,
  GOOGLE_OAUTH_COOKIE,
  googleClientId,
  googleOAuthCookieOptions,
  googleRedirectUri,
} from '@/lib/auth/google-oauth'

export function GET(request: NextRequest) {
  const clientId = googleClientId()
  const redirectUri = googleRedirectUri(request)
  const actorType = request.nextUrl.searchParams.get('actorType')
  if (
    actorType !== null &&
    actorType !== 'USER' &&
    actorType !== 'SPECIALIST'
  ) {
    return NextResponse.redirect(
      new URL('/login?google=failed', redirectUri),
      303,
    )
  }
  if (!clientId) {
    return NextResponse.redirect(
      new URL('/login?google=unavailable', redirectUri),
      303,
    )
  }

  const { url, cookieValue } = createGoogleAuthorization(
    clientId,
    redirectUri,
    actorType ?? undefined,
  )
  const response = NextResponse.redirect(url, 303)
  response.cookies.set(
    GOOGLE_OAUTH_COOKIE,
    cookieValue,
    googleOAuthCookieOptions(),
  )
  return response
}
