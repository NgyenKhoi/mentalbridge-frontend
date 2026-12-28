import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'

import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REQUEST_PATH_HEADER,
} from '@/lib/auth/session-cookies'

import { proxy } from './proxy'

describe('proxy', () => {
  it('optimistically redirects anonymous protected-route access', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/dashboard?tab=today'),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fdashboard%3Ftab%3Dtoday',
    )
  })

  it('protects resources before rendering their authenticated layout', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/resources/resource-1'),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fresources%2Fresource-1',
    )
  })

  it('protects the stress session before rendering it', () => {
    const response = proxy(
      new NextRequest(
        'https://mentalbridge.test/go-stress?tool=BREATHE&quick=1',
      ),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fgo-stress%3Ftool%3DBREATHE%26quick%3D1',
    )
  })

  it('protects the chặng report', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/chang/2026-12-04'),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fchang%2F2026-12-04',
    )
  })

  it('protects the standalone user call window', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/call/appointment-1?join=1'),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/login?next=%2Fcall%2Fappointment-1%3Fjoin%3D1',
    )
  })

  it('renews a session that has only its refresh cookie left', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/journal?entry=1', {
        headers: { Cookie: `${REFRESH_COOKIE_NAME}=opaque` },
      }),
    )

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'https://mentalbridge.test/api/identity/session/renew?next=%2Fjournal%3Fentry%3D1',
    )
  })

  it('allows a request with a session hint without treating it as authorization', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/dashboard', {
        headers: { Cookie: `${ACCESS_COOKIE_NAME}=opaque` },
      }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-next')).toBe('1')
  })

  it('passes the requested page on to server-side session checks', () => {
    const response = proxy(
      new NextRequest('https://mentalbridge.test/journal?entry=1', {
        headers: {
          Cookie: `${ACCESS_COOKIE_NAME}=opaque`,
          [REQUEST_PATH_HEADER]: '/forged',
        },
      }),
    )

    expect(
      response.headers.get(`x-middleware-request-${REQUEST_PATH_HEADER}`),
    ).toBe('/journal?entry=1')
  })
})
