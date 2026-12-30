import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REQUEST_PATH_HEADER,
} from '@/lib/auth/session-cookies'

export function proxy(request: NextRequest) {
  if (request.cookies.has(ACCESS_COOKIE_NAME)) {
    // Server Components cannot read the URL; requireCurrentAccount needs it to renew without losing the page.
    const headers = new Headers(request.headers)
    headers.set(
      REQUEST_PATH_HEADER,
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    )
    return NextResponse.next({ request: { headers } })
  }

  const target = new URL(
    request.cookies.has(REFRESH_COOKIE_NAME)
      ? '/api/identity/session/renew'
      : '/login',
    request.url,
  )
  target.searchParams.set(
    'next',
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  )
  return NextResponse.redirect(target)
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/journal/:path*',
    '/assessments/:path*',
    '/specialists/:path*',
    '/appointments/:path*',
    '/call/:path*',
    '/messages/:path*',
    '/ai-companion/:path*',
    '/analytics/:path*',
    '/nhin-lai/:path*',
    '/go-stress/:path*',
    '/chang/:path*',
    '/subscription/:path*',
    '/notifications/:path*',
    '/profile/:path*',
    '/community/:path*',
    '/initial-check/:path*',
    '/onboarding/:path*',
    '/support-plan/:path*',
    '/support-guides/:path*',
    '/resources/:path*',
    '/admin/:path*',
    '/specialist/:path*',
  ],
}
