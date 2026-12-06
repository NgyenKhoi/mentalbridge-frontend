// Ported from mentalbridge/features/mam/assist/mam-assist.test.tsx; keep in sync.
import { act, renderHook, waitFor } from '@testing-library/react-native'

import { mamDailyKey } from '../core/mam-daily'
import { useMamSuppress } from '../core/mam-suppression'
import {
  assistSilencedToday,
  resetMamAssistForTests,
  useAssistGate,
  useAssistPlan,
  useMamAssist,
  usePublishMamAssist,
  type MamAssistSpec,
} from '../mam-assist'
import { setMamHidden } from '../mam-preferences'
import { readMamStore } from '../mam-store'
import { setMamAccountId } from '../mam-account'
import { ACCOUNT, FREE, PLUS, assistApi, resetAssist } from './assist-test-kit'
import { dayBounds, flattenSlots, slotTimeLabel } from './assist-slot-flow'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))

beforeEach(() => resetAssist())
afterEach(() => {
  resetMamAssistForTests()
  jest.useRealTimers()
})

const spec = (kind: 'loading' | 'note'): MamAssistSpec => ({
  key: 'p',
  text: 'Mầm',
  onLater: () => {},
  body:
    kind === 'loading'
      ? { kind: 'loading', status: '' }
      : { kind: 'note', status: '', tone: 'plain', buttons: [] },
})

describe('the published offer', () => {
  it('shows the offer while its page is mounted and clears it on unmount', async () => {
    const host = await renderHook(() => useMamAssist())
    const page = await renderHook(() => usePublishMamAssist(spec('note')))
    expect(host.result.current?.spec.key).toBe('p')
    await page.unmount()
    expect(host.result.current).toBeNull()
  })

  it('bumps the step when the body kind changes, so the bubble swaps with a fade', async () => {
    const host = await renderHook(() => useMamAssist())
    const page = await renderHook(
      ({ s }: { s: MamAssistSpec }) => usePublishMamAssist(s),
      { initialProps: { s: spec('note') } },
    )
    expect(host.result.current?.step).toBe(0)
    await act(async () => page.rerender({ s: spec('note') }))
    expect(host.result.current?.step).toBe(0)
    await act(async () => page.rerender({ s: spec('loading') }))
    expect(host.result.current?.step).toBe(1)
  })

  it('a null spec hides the offer, and an old page cannot clear a newer one', async () => {
    const host = await renderHook(() => useMamAssist())
    const first = await renderHook(
      ({ s }: { s: MamAssistSpec | null }) => usePublishMamAssist(s),
      { initialProps: { s: spec('note') as MamAssistSpec | null } },
    )
    await act(async () => first.rerender({ s: null }))
    expect(host.result.current).toBeNull()
    const second = await renderHook(() => usePublishMamAssist(spec('loading')))
    await first.unmount()
    expect(host.result.current?.spec.body.kind).toBe('loading')
    await second.unmount()
  })
})

describe('the gate (per local day silence, no-interrupt zones)', () => {
  it('opens for a signed-in dock and closes without an account', async () => {
    const gate = await renderHook(() => useAssistGate('resources'))
    expect(gate.result.current.open).toBe(true)
    await act(async () => setMamAccountId(null))
    expect(gate.result.current.open).toBe(false)
  })

  it('"later" silences that page for the day and this account only', async () => {
    const gate = await renderHook(() => useAssistGate('resources'))
    await act(async () => gate.result.current.later())
    expect(gate.result.current.open).toBe(false)
    expect(
      readMamStore(mamDailyKey('assist-later-resources', ACCOUNT)),
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(assistSilencedToday('resources', ACCOUNT)).toBe(true)
    expect(assistSilencedToday('resources', 'acct-2')).toBe(false)
    expect(assistSilencedToday('specialists', ACCOUNT)).toBe(false)
    // A new visit stays silent; another page still opens.
    expect(
      (await renderHook(() => useAssistGate('resources'))).result.current.open,
    ).toBe(false)
    expect(
      (await renderHook(() => useAssistGate('specialists'))).result.current
        .open,
    ).toBe(true)
  })

  it('a silence of an earlier day does not count', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T05:00:00Z') })
    const first = await renderHook(() => useAssistGate('resources'))
    await act(async () => first.result.current.later())
    expect(assistSilencedToday('resources', ACCOUNT)).toBe(true)
    jest.setSystemTime(new Date('2026-12-02T05:00:00Z'))
    expect(assistSilencedToday('resources', ACCOUNT)).toBe(false)
  })

  it('stays closed while Mầm is hidden or a feature zone (safety, dirty form) is up', async () => {
    const gate = await renderHook(() => useAssistGate('resources'))
    await act(async () => setMamHidden(true))
    expect(gate.result.current.open).toBe(false)
    await act(async () => setMamHidden(false))
    expect(gate.result.current.open).toBe(true)
    const zone = await renderHook(() => useMamSuppress(true, 'hide'))
    expect(gate.result.current.open).toBe(false)
    await zone.unmount()
    const form = await renderHook(() => useMamSuppress(true))
    expect(gate.result.current.open).toBe(false)
    await form.unmount()
    expect(gate.result.current.open).toBe(true)
  })
})

describe('the Plus gate (Consultation facts, read once while Mầm may offer)', () => {
  const read = async (enabled: boolean) =>
    renderHook(() => useAssistPlan(enabled, assistApi.current))

  it('paid, and an outage that is never free', async () => {
    assistApi.current.credits.mockResolvedValue(PLUS)
    const paid = await read(true)
    await waitFor(() => expect(paid.result.current.status).toBe('paid'))
    expect(paid.result.current.account).toBe(PLUS)
    assistApi.current.credits.mockRejectedValue(new Error('down'))
    const down = await read(true)
    await waitFor(() => expect(down.result.current.status).toBe('unavailable'))
  })

  it('reads nothing while Mầm may not offer', async () => {
    const quiet = await read(false)
    await act(async () => {})
    expect(quiet.result.current.status).toBe('loading')
    expect(assistApi.current.credits).not.toHaveBeenCalled()
  })

  it('a FREE answer is free, an expired or half answer is not an offer', async () => {
    assistApi.current.credits.mockResolvedValue(FREE)
    const free = await read(true)
    await waitFor(() => expect(free.result.current.status).toBe('free'))
    assistApi.current.credits.mockResolvedValue({
      ...FREE,
      entitlementState: 'EXPIRED',
    })
    const expired = await read(true)
    await waitFor(() => expect(expired.result.current.status).toBe('expired'))
    assistApi.current.credits.mockResolvedValue({ packageCode: 'PLUS' })
    const half = await read(true)
    await waitFor(() => expect(half.result.current.status).toBe('unavailable'))
  })
})

const slot = (id: string, startAt: string) => ({
  id,
  startAt,
  endAt: startAt,
  timezone: 'Asia/Ho_Chi_Minh',
  modality: 'IN_APP_CHAT' as const,
  specialistAccountId: 's',
  version: 1,
})
const items = [
  {
    specialistAccountId: 's1',
    displayName: 'An',
    selectableSlots: [
      slot('b', '2026-12-01T03:00:00Z'),
      slot('a', '2026-12-01T01:00:00Z'),
    ],
  },
  {
    specialistAccountId: 's2',
    displayName: 'Bình',
    selectableSlots: [
      slot('c', '2026-12-01T00:00:00Z'),
      slot('d', '2026-12-01T05:00:00Z'),
    ],
  },
]

describe('slots', () => {
  it('flattens in the server order of specialists, earliest first within one, at most three', () => {
    expect(flattenSlots(items).map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(flattenSlots(items, 4).map((s) => s.specialistName)).toEqual([
      'An',
      'An',
      'Bình',
      'Bình',
    ])
  })

  it('labels a slot as time, weekday and day/month in its own zone', () => {
    // 2026-12-01 is a Tuesday; 01:00Z is 08:00 in Ho Chi Minh City.
    expect(slotTimeLabel('2026-12-01T01:00:00Z', 'Asia/Ho_Chi_Minh')).toBe(
      '08:00 thứ ba 01/12',
    )
  })

  it('bounds a day from now (today) or from its start, ending at the next midnight', () => {
    const now = new Date(2026, 10, 30, 10, 0)
    jest.useFakeTimers({ now })
    const today = dayBounds('today', now)
    // Today starts no earlier than now and ends within a day.
    expect(new Date(today.from).getTime()).toBe(now.getTime())
    expect(Date.parse(today.to) - Date.parse(today.from)).toBeLessThanOrEqual(
      86_400_000,
    )
    const later = dayBounds('2099-01-05', now)
    expect(new Date(later.from).getTime()).toBe(new Date(2099, 0, 5).getTime())
    expect(new Date(later.to).getTime()).toBe(new Date(2099, 0, 6).getTime())
  })
})
