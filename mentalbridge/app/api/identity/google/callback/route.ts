import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { primaryWorkspacePath } from '@/features/auth/model/workspace'
import { correlationIdFrom } from '@/lib/auth/bff-response'
import {
  GOOGLE_OAUTH_COOKIE,
  googleOAuthCookieOptions,
  googleRedirectUri,
  googleSignInFailure,
  readGoogleAuthorization,
} from '@/lib/auth/google-oauth'
import { identityClient } from '@/lib/auth/identity-client'
import { applySessionCookies } from '@/lib/auth/session-cookies'

export async function GET(request: NextRequest) {
  const correlationId = correlationIdFrom(request)
  const redirectUri = googleRedirectUri(request)
  const params = request.nextUrl.searchParams
  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, redirectUri), 303)
    // One authorization per attempt: the state and verifier never outlive the callback.
    response.cookies.set(GOOGLE_OAUTH_COOKIE, '', googleOAuthCookieOptions(0))
    return response
  }

  // The person closed or cancelled Google's chooser: back to login without an error.
  if (params.get('error') === 'access_denied') return redirectTo('/login')

  const code = params.get('code')
  const authorization = readGoogleAuthorization(
    request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value,
    params.get('state'),
  )
  if (!code || !authorization) return redirectTo('/login?google=failed')

  try {
    const tokenPair = await identityClient.signInWithGoogle(
      {
        code,
        codeVerifier: authorization.codeVerifier,
        redirectUri,
        ...(authorization.actorType
          ? { actorType: authorization.actorType }
          : {}),
      },
      correlationId,
    )
    const account = await identityClient.getOwnAccount(
      tokenPair.accessToken,
      correlationId,
    )
    const workspace = primaryWorkspacePath(account.roles)
    if (!workspace) return redirectTo('/login?google=failed')
    const response = redirectTo(workspace)
    applySessionCookies(response, tokenPair)
    return response
  } catch (error) {
    return redirectTo(`/login?google=${googleSignInFailure(error)}`)
  }
}
