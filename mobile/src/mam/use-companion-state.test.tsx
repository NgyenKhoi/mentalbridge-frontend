// Ported from mentalbridge/features/mam/use-companion-state.test.tsx; keep in sync.
import { act, renderHook, waitFor } from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import {
  bindCompanionApi,
  resetCompanionStateForTests,
} from './companion-state'
import { useCompanionState } from './use-companion-state'

const state = (goal: 'SLEEP' | null, revision: number) => ({
  focus: goal ? { goal, chosenOn: '2026-11-27' } : null,
  chapters: [],
  commitments: [],
  ui: { guide: null, seen: [] },
  revision,
})

describe('useCompanionState', () => {
  beforeEach(() => resetCompanionStateForTests())

  it('loads the state once and follows a patch made through it', async () => {
    bindCompanionApi({
      get: jest.fn(async () => ({ data: state(null, 1) })),
      patch: jest.fn(async () => ({ data: state('SLEEP', 2) })),
    } as unknown as AxiosInstance)

    const { result } = await renderHook(() => useCompanionState('acc-hook'))
    await waitFor(() => expect(result.current.state?.revision).toBe(1))

    await act(async () => {
      await result.current.patch({
        focus: { goal: 'SLEEP', chosenOn: '2026-11-27' },
      })
    })

    expect(result.current.state?.focus?.goal).toBe('SLEEP')
  })

  it('stays null, without throwing, when there is no account or the server fails', async () => {
    bindCompanionApi({
      get: jest.fn(async () => {
        throw new Error('offline')
      }),
    } as unknown as AxiosInstance)

    const signedOut = await renderHook(() => useCompanionState(null))
    await expect(signedOut.result.current.refresh()).resolves.toBeNull()
    await expect(
      signedOut.result.current.patch({ guide: null }),
    ).resolves.toBeNull()

    const failing = await renderHook(() => useCompanionState('acc-down'))
    await expect(failing.result.current.refresh()).resolves.toBeNull()
    expect(failing.result.current.state).toBeNull()
  })
})
