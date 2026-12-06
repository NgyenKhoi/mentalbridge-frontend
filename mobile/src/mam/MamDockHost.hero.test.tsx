import { render, screen, waitFor } from '@testing-library/react-native'
import {
  useReducedMotion,
  withSequence,
  withTiming,
} from 'react-native-reanimated'

import { resetMamRendererFailure } from './core/mam-failure'
import { resetMamWelcomeAttempts } from './core/mam-welcome-attempts'
import { MamDockHost } from './MamDockHost'
import { resetMamPreferences } from './mam-preferences'
import { resetMamWelcomeSession } from './mam-welcome-session'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const rive = require('@rive-app/react-native')

jest.mock('expo-router', () => ({
  usePathname: () => '/journal',
  useGlobalSearchParams: () => ({}),
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    status: 'authenticated',
    session: { role: 'USER', subject: 'hero-account' },
  }),
}))
jest.mock('@/config/runtime-config-context', () => ({
  useRuntimeConfig: () => ({ apiBaseUrl: 'http://localhost', apiTimeoutMs: 1 }),
}))
jest.mock('./mam-data', () => ({
  readMamTrajectory: jest.fn(async () => {
    throw new Error('offline')
  }),
  readMamJournalReply: jest.fn(async () => null),
  readMamHomeNextStep: jest.fn(async () => {
    throw new Error('offline')
  }),
}))
jest.mock('./mam-consent', () => ({
  readAiConsent: jest.fn(async () => {
    throw new Error('offline')
  }),
}))
jest.mock('@/api/api-client', () => ({
  createApiClient: () => ({
    get: jest.fn(async () => {
      throw new Error('offline')
    }),
  }),
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))
// A hero celebration is playing (its director is covered by use-mam-celebrations.test).
jest.mock('./use-mam-celebrations', () => ({
  useMamCelebrations: () => ({
    oneShot: { kind: 'celebrate_hero', key: 'celebration:1' },
    bubbleText: null,
    flight: true,
    party: true,
    dismiss: () => undefined,
  }),
  useMamCelebrationNote: () => null,
}))

beforeEach(() => {
  rive.useRiveFile.mockReturnValue({
    riveFile: {},
    isLoading: false,
    error: null,
  })
  rive.__reset()
  resetMamPreferences()
  resetMamRendererFailure()
  resetMamWelcomeAttempts()
  resetMamWelcomeSession()
  jest.mocked(withSequence).mockClear()
  jest.mocked(withTiming).mockClear()
})

const riseCalls = () =>
  jest
    .mocked(withTiming)
    .mock.calls.filter(
      ([value, config]) => value === -14 && config?.duration === 490,
    )

it('lifts the dock 14 px and settles it over 1400 ms while a hero celebration plays', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(false)
  await render(<MamDockHost />)
  expect(screen.getByTestId('mam-dock')).toBeOnTheScreen()
  await waitFor(() => expect(riseCalls()).toHaveLength(1))
  expect(withTiming).toHaveBeenCalledWith(
    0,
    expect.objectContaining({ duration: 910 }),
  )
  expect(withSequence).toHaveBeenCalled()
})

it('skips the rise under reduced motion', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true)
  await render(<MamDockHost />)
  expect(screen.getByTestId('mam-dock')).toBeOnTheScreen()
  expect(riseCalls()).toHaveLength(0)
})
