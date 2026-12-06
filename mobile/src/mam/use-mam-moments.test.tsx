// Ported from mentalbridge/features/mam/use-mam-moments.test.tsx; keep in sync.
import { act, renderHook, waitFor } from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import {
  bindCompanionApi,
  resetCompanionStateForTests,
} from './companion-state'
import { dispatchMamMoment } from './core/mam-moments'
import { mamToday } from './core/mam-time'
import { readMamStore, resetMamStore } from './mam-store'
import { MAM_STAY_MS, useMamMoments } from './use-mam-moments'

const ACCOUNT = 'acc-moments'
const state = {
  focus: null,
  chapters: [],
  commitments: [],
  ui: { guide: null, seen: [] },
  revision: 1,
}

beforeEach(() => {
  resetMamStore()
  resetCompanionStateForTests()
  bindCompanionApi({
    get: jest.fn(async () => ({ data: state })),
    patch: jest.fn(async () => ({ data: state })),
    post: jest.fn(async () => ({ data: state })),
  } as unknown as AxiosInstance)
})

const setup = (ready = true, pathname = '/user') =>
  renderHook(
    (p: { ready: boolean }) => useMamMoments(ACCOUNT, pathname, p.ready),
    { initialProps: { ready } },
  )

it('shows a booking moment once, comforts first, and never again after it was closed', async () => {
  const hook = await setup()
  await act(async () =>
    dispatchMamMoment({ kind: 'booking-declined', key: 'declined:a1' }),
  )
  await waitFor(() => expect(hook.result.current.bubble?.kind).toBe('ask'))
  expect(hook.result.current.key).toBe('declined:a1')
  await act(async () => hook.result.current.close())
  expect(hook.result.current.bubble).toBeNull()
  await act(async () =>
    dispatchMamMoment({ kind: 'booking-declined', key: 'declined:a1' }),
  )
  expect(hook.result.current.bubble).toBeNull()
})

it('waits in line while she is not ready, one moment at a time', async () => {
  const hook = await setup(false)
  await act(async () => {
    dispatchMamMoment({ kind: 'booking-requested', key: 'requested:a1' })
    dispatchMamMoment({ kind: 'booking-confirmed', key: 'confirmed:a1' })
  })
  expect(hook.result.current.bubble).toBeNull()
  await hook.rerender({ ready: true })
  await waitFor(() => expect(hook.result.current.key).toBe('requested:a1'))
  await act(async () => hook.result.current.close())
  expect(hook.result.current.key).toBe('confirmed:a1')
})

it('keeps the screening moments out of the app (they belong to the web screening only)', async () => {
  const hook = await setup()
  await act(async () =>
    dispatchMamMoment({ kind: 'screening-half', key: 'screening:half' }),
  )
  expect(hook.result.current.bubble).toBeNull()
})

it('"Để Mầm ở đây" sits her beside the user for a while; the reminder is kept for tomorrow', async () => {
  jest.useFakeTimers()
  const hook = await setup()
  await act(async () =>
    dispatchMamMoment({
      kind: 'plan-skipped',
      key: 'skipped:o1',
      href: '/support-plan',
    }),
  )
  const bubble = hook.result.current.bubble
  if (bubble?.kind !== 'ask') throw new Error('ask expected')
  const remind = bubble.actions.find((action) => action.go === 'remind')!
  await act(async () => hook.result.current.act(remind))
  expect(hook.result.current.staying).toBe(true)
  expect(readMamStore(`mentalbridge_mam_moment-remind:${ACCOUNT}`)).toBe(
    `${mamToday()}|/support-plan`,
  )
  await act(async () => {
    await jest.advanceTimersByTimeAsync(MAM_STAY_MS + 100)
  })
  expect(hook.result.current.staying).toBe(false)
  jest.useRealTimers()
})
