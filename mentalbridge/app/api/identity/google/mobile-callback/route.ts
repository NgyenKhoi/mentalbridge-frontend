import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

/*
 * Google only redirects to https, so the mobile app registers this page as its
 * redirect URI. It never redeems the code: it forwards Google's answer to the
 * app's own scheme, where only the app holds the PKCE verifier needed to
 * exchange it through POST /api/v1/auth/google.
 *
 * The app puts its scheme at the start of `state` ("<scheme>.<random>"); only
 * the MentalBridge schemes are accepted so this can never redirect elsewhere.
 */
const APP_SCHEMES = new Set(['mentalbridge', 'mentalbridge-dev'])
const STATE = /^([a-z][a-z-]{0,31})\.([A-Za-z0-9_-]{16,128})$/
const FORWARDED = ['code', 'state', 'error'] as const
const MAX_PARAM_LENGTH = 2048

export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const state = params.get('state') ?? ''
  const scheme = STATE.exec(state)?.[1]
  if (!scheme || !APP_SCHEMES.has(scheme)) {
    return new NextResponse('Liên kết đăng nhập không hợp lệ.', {
      status: 400,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  const target = new URLSearchParams()
  for (const key of FORWARDED) {
    const value = params.get(key)
    if (value && value.length <= MAX_PARAM_LENGTH) target.set(key, value)
  }
  const response = NextResponse.redirect(
    `${scheme}://auth/google?${target.toString()}`,
    302,
  )
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}
