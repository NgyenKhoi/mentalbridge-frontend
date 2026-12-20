import { createHash } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { GET as callback } from './callback/route'
import { GET as start } from './start/route'

const correlationId = '8fb5720a-53ab-40db-9cf4-f5cfabbdaf65'
const redirectUri = 'https://app.example.test/api/identity/google/callback'

function request(path: string, cookie?: string) {
  const headers = new Headers({
    Host: 'localhost',
    'X-Correlation-Id': correlationId,
  })
  if (cookie) headers.set('Cookie', `mentalbridge_google_oauth=${cookie}`)
  return new NextRequest(`http://localhost${path}`, { headers })
}

function json(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  })
}

const tokenPair = {
  accessToken: 'access-secret',
  tokenType: 'Bearer',
  expiresIn: 900,
  refreshToken: 'r'.repeat(43),
  refreshExpiresAt: '2099-09-01T00:00:00Z',
}

function account(roles: string[]) {
  return {
    accountId: '94464b2b-a7fd-46fd-9310-64ef4eac7de7',
    email: 'member@example.com',
    status: 'ACTIVE',
    roles,
    emailVerified: true,
    createdAt: '2026-08-20T00:00:00Z',
    updatedAt: '2026-08-20T00:00:00Z',
    version: 2,
  }
}

function problem(code: string, status: number) {
  return json(
    { type: '/problems/x', title: 'x', status, code, correlationId },
    status,
    'application/problem+json',
  )
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubEnv('IDENTITY_API_BASE_URL', 'http://identity.test')
  vi.stubEnv('IDENTITY_API_TIMEOUT_MS', '100')
  vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', 'client-123.apps.googleusercontent.com')
  vi.stubEnv('GOOGLE_OAUTH_REDIRECT_URI', redirectUri)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Google sign-in BFF routes', () => {
  it('starts an S256 PKCE authorization bound to a short-lived HttpOnly state cookie', () => {
    const response = start(request('/api/identity/google/start'))
    const location = new URL(response.headers.get('location') ?? '')
    const setCookie = response.headers.get('set-cookie') ?? ''
    const [state, verifier] = decodeURIComponent(
      /mentalbridge_google_oauth=([^;]+)/.exec(setCookie)?.[1] ?? '',
    ).split('.')

    expect(response.status).toBe(303)
    expect(location.origin + location.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    )
    expect(location.searchParams.get('redirect_uri')).toBe(redirectUri)
    expect(location.searchParams.get('scope')).toBe('openid email')
    expect(location.searchParams.get('state')).toBe(state)
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('code_challenge')).toBe(
      createHash('sha256')
        .update(verifier ?? '')
        .digest('base64url'),
    )
    expect(verifier).toHaveLength(43)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('Path=/api/identity/google')
    expect(setCookie).toContain('Max-Age=600')
  })

  it('sends people back to login when Google sign-in is not configured', () => {
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', '')

    const response = start(request('/api/identity/google/start'))

    expect(response.headers.get('location')).toBe(
      'https://app.example.test/login?google=unavailable',
    )
  })

  it.each(['USER', 'SPECIALIST'])(
    'carries the selected %s role from start through the matched callback, ignoring callback role overrides',
    async (actorType) => {
      const started = start(
        request(`/api/identity/google/start?actorType=${actorType}`),
      )
      const location = new URL(started.headers.get('location') ?? '')
      const cookie = decodeURIComponent(
        /mentalbridge_google_oauth=([^;]+)/.exec(
          started.headers.get('set-cookie') ?? '',
        )?.[1] ?? '',
      )
      expect(cookie.split('.')[2]).toBe(actorType)
      const upstream = vi
        .fn()
        .mockResolvedValueOnce(json(tokenPair))
        .mockResolvedValueOnce(json(account([actorType])))
      vi.stubGlobal('fetch', upstream)

      const response = await callback(
        request(
          `/api/identity/google/callback?code=c0de&state=${location.searchParams.get('state')}&actorType=ADMIN`,
          cookie,
        ),
      )

      expect(
        JSON.parse(upstream.mock.calls[0]?.[1]?.body as string),
      ).toMatchObject({ actorType })
      expect(response.headers.get('location')).toBe(
        `https://app.example.test/${actorType === 'SPECIALIST' ? 'specialist/' : ''}dashboard`,
      )
    },
  )

  it.each(['ADMIN', 'unknown', ''])(
    'refuses an unsupported registration role %s before redirecting to Google',
    (actorType) => {
      const response = start(
        request(`/api/identity/google/start?actorType=${actorType}`),
      )
      expect(response.headers.get('location')).toBe(
        'https://app.example.test/login?google=failed',
      )
      expect(response.cookies.get('mentalbridge_google_oauth')).toBeUndefined()
    },
  )

  it.each([
    `s1.${'v'.repeat(43)}.ADMIN`,
    `s1.${'v'.repeat(43)}.SPECIALIST.extra`,
  ])(
    'rejects a malformed attempt cookie without calling Identity',
    async (cookie) => {
      const upstream = vi.fn()
      vi.stubGlobal('fetch', upstream)
      const response = await callback(
        request('/api/identity/google/callback?code=c&state=s1', cookie),
      )
      expect(response.headers.get('location')).toBe(
        'https://app.example.test/login?google=failed',
      )
      expect(upstream).not.toHaveBeenCalled()
    },
  )

  it.each([json({}, 503), json(account(['UNKNOWN']))])(
    'does not install a session or fall back to the user workspace when the account cannot be resolved',
    async (accountResponse) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(json(tokenPair))
          .mockResolvedValueOnce(accountResponse),
      )

      const response = await callback(
        request(
          '/api/identity/google/callback?code=c&state=s1',
          `s1.${'v'.repeat(43)}.SPECIALIST`,
        ),
      )

      expect(response.headers.get('location')).toMatch(/\/login\?google=/)
      expect(response.headers.get('location')).not.toContain('/dashboard')
      expect(response.headers.get('set-cookie') ?? '').not.toContain(
        'mentalbridge_access=',
      )
      expect(response.headers.get('set-cookie') ?? '').not.toContain(
        'mentalbridge_refresh=',
      )
    },
  )

  it('flags an account Identity has just created for the anonymous result claim', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(json(tokenPair))
        .mockResolvedValueOnce(
          json({ ...account(['USER']), createdAt: new Date().toISOString() }),
        ),
    )

    const response = await callback(
      request(
        '/api/identity/google/callback?code=c0de&state=s1',
        `s1.${'v'.repeat(43)}`,
      ),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('set-cookie') ?? '').toMatch(
      /mb_new_google_account=1; Path=\/; Expires=[^;]+; Max-Age=300; SameSite=lax/,
    )
  })

  it('signs in, sets session cookies and opens the account workspace', async () => {
    const upstream = vi
      .fn()
      .mockResolvedValueOnce(json(tokenPair))
      .mockResolvedValueOnce(json(account(['SPECIALIST'])))
    vi.stubGlobal('fetch', upstream)

    const response = await callback(
      request(
        '/api/identity/google/callback?code=c0de&state=s1',
        `s1.${'v'.repeat(43)}`,
      ),
    )
    const setCookie = response.headers.get('set-cookie') ?? ''

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'https://app.example.test/specialist/dashboard',
    )
    expect(setCookie).toContain('mentalbridge_access=access-secret')
    expect(setCookie).toMatch(/mentalbridge_google_oauth=;/)
    // An existing account never gets the new-account flag, so it cannot claim an anonymous result.
    expect(setCookie).not.toContain('mb_new_google_account')
    expect(JSON.parse(upstream.mock.calls[0]?.[1]?.body as string)).toEqual({
      code: 'c0de',
      codeVerifier: 'v'.repeat(43),
      redirectUri,
    })
  })

  it('refuses a callback whose state does not match without calling Identity', async () => {
    const upstream = vi.fn()
    vi.stubGlobal('fetch', upstream)

    const mismatched = await callback(
      request(
        '/api/identity/google/callback?code=c&state=other',
        `s1.${'v'.repeat(43)}`,
      ),
    )
    const missingCookie = await callback(
      request('/api/identity/google/callback?code=c&state=s1'),
    )
    const cancelled = await callback(
      request('/api/identity/google/callback?error=access_denied&state=s1'),
    )

    expect(mismatched.headers.get('location')).toBe(
      'https://app.example.test/login?google=failed',
    )
    expect(missingCookie.headers.get('location')).toBe(
      'https://app.example.test/login?google=failed',
    )
    expect(cancelled.headers.get('location')).toBe(
      'https://app.example.test/login',
    )
    expect(upstream).not.toHaveBeenCalled()
  })

  it.each([
    ['GOOGLE_EMAIL_UNVERIFIED', 403, 'unverified'],
    ['INVALID_CREDENTIALS', 401, 'blocked'],
    ['GOOGLE_SIGN_IN_UNAVAILABLE', 503, 'unavailable'],
    ['GOOGLE_SIGN_IN_REJECTED', 401, 'failed'],
    ['GOOGLE_ACCOUNT_ROLE_MISMATCH', 409, 'role-mismatch'],
  ])(
    'maps %s to a login notice without a session',
    async (code, status, notice) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(problem(code, status)))

      const response = await callback(
        request(
          '/api/identity/google/callback?code=c&state=s1',
          `s1.${'v'.repeat(43)}`,
        ),
      )

      expect(response.headers.get('location')).toBe(
        `https://app.example.test/login?google=${notice}`,
      )
      expect(response.headers.get('set-cookie') ?? '').not.toContain(
        'mentalbridge_access=',
      )
    },
  )
})
