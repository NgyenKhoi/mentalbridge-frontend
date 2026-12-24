// Ported (the happy path) from mentalbridge/features/mam/use-mam-celebrations.test.tsx; keep in sync.
import { act, renderHook } from '@testing-library/react-native'

import {
  achievementKey,
  dispatchMamAwardRead,
  type MamAwardRead,
} from './core/mam-celebrations'
import { MAM_ONE_SHOT_MS } from './core/mam-contract'
import { setMamAccountId } from './mam-account'
import { resetMamStore } from './mam-store'
import { resetMamAwardReads } from './use-mam-award-reads'
import { useMamCelebrations } from './use-mam-celebrations'

const ACCOUNT = 'acc-cel'

const read = (awards: { id: string; at: number }[]): MamAwardRead => ({
  scope: 'achievements:CARE',
  available: true,
  visible: true,
  readAt: Date.now(),
  awards: awards.map(({ id, at }) => ({
    key: achievementKey(id, new Date(at).toISOString()),
    kind: 'achievement',
    at,
    title: `Thành tựu ${id}`,
  })),
})

type Props = Parameters<typeof useMamCelebrations>[0]
const props = (patch: Partial<Props> = {}): Props => ({
  accountId: ACCOUNT,
  pathname: '/user',
  allowed: true,
  blocked: false,
  readAchievements: jest.fn(async () => undefined),
  ...patch,
})

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 5, 10, 0, 0) })
  resetMamStore()
  resetMamAwardReads()
  setMamAccountId(ACCOUNT)
})
afterEach(() => {
  setMamAccountId(null)
  jest.useRealTimers()
})

it('seeds silently, then plays one celebration for a new award, then its bubble', async () => {
  const hook = await renderHook((p: Props) => useMamCelebrations(p), {
    initialProps: props(),
  })
  // The first read is the baseline: what the user already has never plays.
  await act(async () =>
    dispatchMamAwardRead(
      read([{ id: 'old', at: Date.now() - 3 * 86_400_000 }]),
    ),
  )
  await advance(15_000)
  expect(hook.result.current.oneShot).toBeNull()

  await act(async () =>
    dispatchMamAwardRead(
      read([
        { id: 'old', at: Date.now() - 3 * 86_400_000 },
        { id: 'new', at: Date.now() - 1000 },
      ]),
    ),
  )
  await advance(11_000)
  expect(hook.result.current.oneShot?.kind).toBe('celebrate_hero')
  expect(hook.result.current.flight).toBe(true)
  expect(hook.result.current.bubbleText).toBeNull()

  await advance(MAM_ONE_SHOT_MS.celebrate_hero + 100)
  expect(hook.result.current.oneShot).toBeNull()
  expect(hook.result.current.bubbleText).toContain('Thành tựu new')
  await act(async () => hook.result.current.dismiss())
  expect(hook.result.current.bubbleText).toBeNull()
})

it('holds a celebration back while the host is blocked, and plays nothing where it is not allowed', async () => {
  const hook = await renderHook((p: Props) => useMamCelebrations(p), {
    initialProps: props({ blocked: true }),
  })
  await act(async () => dispatchMamAwardRead(read([])))
  await act(async () =>
    dispatchMamAwardRead(read([{ id: 'new', at: Date.now() - 1000 }])),
  )
  await advance(20_000)
  expect(hook.result.current.oneShot).toBeNull()
  await hook.rerender(props({ allowed: false }))
  await advance(20_000)
  expect(hook.result.current.oneShot).toBeNull()
})
