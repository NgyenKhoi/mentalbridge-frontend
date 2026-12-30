import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const care = vi.hoisted(() => ({ lookupSafetyDirectory: vi.fn() }))
vi.mock('@/lib/care/care-client', () => ({ careClient: care }))

import { POST } from './route'

function post(body: unknown) {
  return POST(
    new NextRequest('http://localhost/api/care/safety-directory', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('safety directory BFF', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    care.lookupSafetyDirectory.mockResolvedValue({
      trigger: 'HELP_NOW',
      state: 'EMPTY',
      entries: [],
    })
  })

  it('rounds the device position to two decimals before forwarding', async () => {
    const response = await post({
      trigger: 'HELP_NOW',
      nearLocation: { latitude: 16.054407, longitude: 108.202167 },
    })
    expect(response.status).toBe(200)
    expect(care.lookupSafetyDirectory).toHaveBeenCalledWith(
      {
        trigger: 'HELP_NOW',
        nearLocation: { latitude: 16.05, longitude: 108.2 },
      },
      expect.any(String),
    )
  })

  it.each([
    ['latitude above 90', { latitude: 91, longitude: 10 }],
    ['longitude below -180', { latitude: 10, longitude: -181 }],
    ['text coordinates', { latitude: '16.05', longitude: 108.2 }],
    ['missing longitude', { latitude: 16.05 }],
    ['extra fields', { latitude: 1, longitude: 2, accuracy: 5 }],
    ['an array', [16.05, 108.2]],
  ])('rejects nearLocation with %s', async (_label, nearLocation) => {
    const response = await post({ trigger: 'HELP_NOW', nearLocation })
    expect(response.status).toBe(400)
    expect(care.lookupSafetyDirectory).not.toHaveBeenCalled()
  })

  it.each([
    ['province', { provinceCode: '01' }],
    ['manual text', { manualLocation: 'Đà Nẵng' }],
  ])('rejects nearLocation combined with %s', async (_label, other) => {
    const response = await post({
      trigger: 'HELP_NOW',
      nearLocation: { latitude: 16.05, longitude: 108.2 },
      ...other,
    })
    expect(response.status).toBe(400)
    expect(care.lookupSafetyDirectory).not.toHaveBeenCalled()
  })

  it('still requires one area choice and keeps province lookups working', async () => {
    expect((await post({ trigger: 'HELP_NOW' })).status).toBe(400)
    expect(
      (await post({ trigger: 'HELP_NOW', provinceCode: '48' })).status,
    ).toBe(200)
    expect(care.lookupSafetyDirectory).toHaveBeenCalledWith(
      { trigger: 'HELP_NOW', provinceCode: '48' },
      expect.any(String),
    )
  })

  it('rejects invalid JSON as a bad request without calling Care', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/care/safety-directory', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"trigger":',
      }),
    )
    expect(response.status).toBe(400)
    expect(care.lookupSafetyDirectory).not.toHaveBeenCalled()
  })
})
