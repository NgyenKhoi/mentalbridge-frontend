import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SpecialistDiscoveryItem } from '@/lib/consultation/consultation-validation'
import { dayBounds, flattenSlots, slotTimeLabel } from './assist-slot-flow'
import {
  assistSilencedToday,
  reopenAssist,
  resetMamAssistForTests,
  silenceAssistToday,
  useMamAssist,
  usePublishMamAssist,
  type MamAssistSpec,
} from './mam-assist'

afterEach(() => {
  resetMamAssistForTests()
  vi.useRealTimers()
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
  it('shows the offer while its page is mounted and clears it on unmount', () => {
    const host = renderHook(() => useMamAssist())
    const page = renderHook(() => usePublishMamAssist(spec('note')))
    expect(host.result.current?.spec.key).toBe('p')
    page.unmount()
    expect(host.result.current).toBeNull()
  })

  it('bumps the step when the body kind changes, so the bubble swaps with a fade', () => {
    const host = renderHook(() => useMamAssist())
    const page = renderHook(({ s }) => usePublishMamAssist(s), {
      initialProps: { s: spec('note') },
    })
    expect(host.result.current?.step).toBe(0)
    act(() => page.rerender({ s: spec('note') }))
    expect(host.result.current?.step).toBe(0)
    act(() => page.rerender({ s: spec('loading') }))
    expect(host.result.current?.step).toBe(1)
  })

  it('a null spec hides the offer, and an old page cannot clear a newer one', () => {
    const host = renderHook(() => useMamAssist())
    const first = renderHook(({ s }) => usePublishMamAssist(s), {
      initialProps: { s: spec('note') as MamAssistSpec | null },
    })
    act(() => first.rerender({ s: null }))
    expect(host.result.current).toBeNull()
    const second = renderHook(() => usePublishMamAssist(spec('loading')))
    first.unmount()
    expect(host.result.current?.spec.body.kind).toBe('loading')
    second.unmount()
  })
})

const slot = (id: string, startAt: string) => ({
  id,
  startAt,
  endAt: startAt,
  timezone: 'Asia/Ho_Chi_Minh',
  modality: 'IN_APP_CHAT',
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
] as unknown as SpecialistDiscoveryItem[]

describe('reopenAssist', () => {
  it('lifts today’s "Để sau" for that page only', () => {
    silenceAssistToday('specialists', 'acct-1')
    silenceAssistToday('support-plan', 'acct-1')
    expect(assistSilencedToday('specialists', 'acct-1')).toBe(true)
    reopenAssist('specialists', 'acct-1')
    expect(assistSilencedToday('specialists', 'acct-1')).toBe(false)
    expect(assistSilencedToday('support-plan', 'acct-1')).toBe(true)
  })
})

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
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const today = dayBounds('today', now)
    expect(new Date(today.from).getTime()).toBe(now.getTime())
    expect(new Date(today.to).getTime()).toBe(new Date(2026, 11, 1).getTime())
    const later = dayBounds('2099-01-05', now)
    expect(new Date(later.from).getTime()).toBe(new Date(2099, 0, 5).getTime())
    expect(new Date(later.to).getTime()).toBe(new Date(2099, 0, 6).getTime())
  })
})
