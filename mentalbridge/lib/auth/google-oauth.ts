import 'server-only'

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import type { NextRequest } from 'next/server'

import { ApiError } from '@/lib/api/api-error'
import type { PublicRegistrationRole } from '@/features/auth/api/identity-contract'

export const GOOGLE_OAUTH_COOKIE = 'mentalbridge_google_oauth'
const GOOGLE_OAUTH_COOKIE_PATH = '/api/identity/google'
const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const AUTHORIZATION_LIFETIME_SECONDS = 600

export type GoogleSignInFailure =
  'failed' | 'unverified' | 'blocked' | 'unavailable' | 'role-mismatch'

export function googleClientId() {
  return process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || null
}

/** Must equal a redirect URI registered on the Google client; set it explicitly behind a proxy. */
export function googleRedirectUri(request: NextRequest) {
  return (
    process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ||
    new URL('/api/identity/google/callback', request.nextUrl.origin).toString()
  )
}

export function createGoogleAuthorization(
  clientId: string,
  redirectUri: string,
  actorType?: PublicRegistrationRole,
) {
  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const url = new URL(GOOGLE_AUTHORIZE_URL)
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString()
  return {
    url,
    cookieValue: [state, verifier, actorType].filter(Boolean).join('.'),
  }
}

/** Returns the attempt only when Google returned the state this browser started with. */
export function readGoogleAuthorization(
  cookieValue: string | undefined,
  returnedState: string | null,
): Readonly<{
  codeVerifier: string
  actorType?: PublicRegistrationRole
}> | null {
  const [state, verifier, actorType, ...extra] = cookieValue?.split('.') ?? []
  if (!state || !verifier || !returnedState) return null
  if (
    extra.length > 0 ||
    (actorType !== undefined &&
      actorType !== 'USER' &&
      actorType !== 'SPECIALIST')
  ) {
    return null
  }
  const expected = Buffer.from(state)
  const actual = Buffer.from(returnedState)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
    ? { codeVerifier: verifier, actorType }
    : null
}

export function googleOAuthCookieOptions(
  maxAge = AUTHORIZATION_LIFETIME_SECONDS,
) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: GOOGLE_OAUTH_COOKIE_PATH,
    maxAge,
  }
}

export function googleSignInFailure(error: unknown): GoogleSignInFailure {
  if (!(error instanceof ApiError)) return 'failed'
  switch (error.code) {
    case 'GOOGLE_EMAIL_UNVERIFIED':
      return 'unverified'
    case 'INVALID_CREDENTIALS':
      return 'blocked'
    case 'GOOGLE_SIGN_IN_UNAVAILABLE':
      return 'unavailable'
    case 'GOOGLE_ACCOUNT_ROLE_MISMATCH':
      return 'role-mismatch'
    default:
      return 'failed'
  }
}
