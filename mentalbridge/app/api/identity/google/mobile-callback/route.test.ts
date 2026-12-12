import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import { GET } from './route'

const nonce = 'a'.repeat(32)

function request(params: Record<string, string>) {
  return new NextRequest(
    `https://app.example.test/api/identity/google/mobile-callback?${new URLSearchParams(params)}`,
  )
}

describe('mobile Google callback', () => {
  it.each(['mentalbridge', 'mentalbridge-dev'])(
    'returns an authorization code only to the allowed %s app',
    (scheme) => {
      const state = `${scheme}.${nonce}`
      const response = GET(
        request({ state, code: 'test-code', extra: 'ignored' }),
      )
      const location = new URL(response.headers.get('location') ?? '')
      expect(response.status).toBe(302)
      expect(location.protocol).toBe(`${scheme}:`)
      expect(location.host + location.pathname).toBe('auth/google')
      expect(Object.fromEntries(location.searchParams)).toEqual({
        state,
        code: 'test-code',
      })
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(response.headers.get('referrer-policy')).toBe('no-referrer')
      expect(response.headers.get('set-cookie')).toBeNull()
    },
  )

  it.each(['', 'mentalbridge.short', `attacker.${nonce}`, `https.${nonce}`])(
    'rejects an invalid or foreign return scheme: %s',
    (state) => {
      const response = GET(request({ state, code: 'test-code' }))
      expect(response.status).toBe(400)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('cache-control')).toBe('no-store')
    },
  )

  it('returns denial without redeeming tokens or forwarding unrecognized parameters', () => {
    const response = GET(
      request({
        state: `mentalbridge.${nonce}`,
        error: 'access_denied',
        error_description: 'ignored',
      }),
    )
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.searchParams.get('error')).toBe('access_denied')
    expect(location.searchParams.has('error_description')).toBe(false)
  })

  it('does not forward oversized authorization values', () => {
    const response = GET(
      request({ state: `mentalbridge.${nonce}`, code: 'x'.repeat(2049) }),
    )
    expect(
      new URL(response.headers.get('location') ?? '').searchParams.has('code'),
    ).toBe(false)
  })
})
