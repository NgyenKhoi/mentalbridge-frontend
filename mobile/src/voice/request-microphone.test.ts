import { PermissionsAndroid, Platform } from 'react-native'
import { createLocalTracks } from 'livekit-client'
import { requestMicrophone } from './request-microphone'

jest.mock('livekit-client', () => ({ createLocalTracks: jest.fn() }))
const original = Platform.OS
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: original })
  jest.restoreAllMocks()
})
it('stops an iOS preflight track before any session or room is created', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' })
  const stop = jest.fn()
  jest
    .mocked(createLocalTracks)
    .mockResolvedValue([{ stop }] as unknown as Awaited<
      ReturnType<typeof createLocalTracks>
    >)
  expect(await requestMicrophone()).toBe(true)
  expect(createLocalTracks).toHaveBeenCalledWith({ audio: true, video: false })
  expect(stop).toHaveBeenCalledTimes(1)
})
it('returns denied Android permission without starting capture', async () => {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  })
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockResolvedValue(PermissionsAndroid.RESULTS.DENIED)
  jest.mocked(createLocalTracks).mockClear()
  expect(await requestMicrophone()).toBe(false)
  expect(createLocalTracks).not.toHaveBeenCalled()
})
