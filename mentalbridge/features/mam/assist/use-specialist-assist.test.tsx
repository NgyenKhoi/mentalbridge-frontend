import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAM_MOMENT_EVENT } from '../mam-moments'
import { useMamSuppress } from '../mam-suppression'
import {
  FREE,
  PLUS,
  api,
  buttonsOf,
  mountOffer,
  pressButton,
  pressChip,
  resetAssist,
  waitForKind,
} from './assist-test-kit'
import { TASKS_HREF } from './assist-help'
import { GONE_COPY, NETWORK_COPY } from './assist-slot-flow'
import { useSpecialistAssist } from './use-specialist-assist'

const mocks = vi.hoisted(() => ({
  credits: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  request: vi.fn(),
  history: vi.fn(),
}))
vi.mock('../MamDockSlot', async (original) => ({
  ...(await original<typeof import('../MamDockSlot')>()),
  useMamAccountId: () => 'acct-1',
}))
vi.mock('@/features/service-credits/api/browser-client', () => ({
  browserServiceCredits: { get: mocks.credits },
}))
vi.mock('@/features/specialist-discovery/api/browser-client', () => ({
  specialistDiscoveryBrowserClient: {
    list: mocks.list,
    detail: mocks.detail,
  },
}))
vi.mock('@/features/appointments/api/browser-client', () => ({
  appointmentBrowserClient: { request: mocks.request },
}))
vi.mock('@/features/assessment/api/browser-care', () => ({
  getSupportEvaluationHistory: mocks.history,
}))

const start = new Date(Date.now() + 3_600_000).toISOString()
const slot = {
  id: 'slot-1',
  specialistAccountId: 'sp-1',
  startAt: start,
  endAt: new Date(Date.parse(start) + 3_600_000).toISOString(),
  timezone: 'Asia/Ho_Chi_Minh',
  modality: 'IN_APP_CHAT',
  version: 1,
}
const item = {
  specialistAccountId: 'sp-1',
  displayName: 'ThS. An',
  selectableSlots: [slot],
}

beforeEach(() => {
  mocks.credits.mockResolvedValue(PLUS)
  mocks.history.mockResolvedValue({
    items: [{ supportEvaluationId: 'eval-1' }],
  })
  mocks.list.mockResolvedValue({ items: [item] })
  mocks.detail.mockResolvedValue(item)
  mocks.request.mockResolvedValue({ id: 'appt-1' })
})
afterEach(() => {
  resetAssist()
  vi.clearAllMocks()
})

async function toConfirm(offer: ReturnType<typeof mountOffer>) {
  await waitForKind(offer.spec, 'choices')
  await pressChip(offer.spec(), 'Hôm nay')
  await waitForKind(offer.spec, 'slots')
  const body = offer.spec()?.body
  if (body?.kind !== 'slots') throw new Error('slots expected')
  await act(async () => body.rows[0].onPick())
  expect(offer.spec()?.body.kind).toBe('confirm')
}

describe('useSpecialistAssist', () => {
  it('offers the slot search to a paid user, with the server discovery and the screened evaluation', async () => {
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Tìm lịch trống giúp bạn nhé?')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'slots')
    expect(mocks.list).toHaveBeenCalledWith(
      expect.objectContaining({ supportEvaluationId: 'eval-1', limit: 10 }),
    )
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    expect(body.rows).toHaveLength(1)
    expect(body.rows[0]).toMatchObject({ title: 'ThS. An' })
    expect(body.rows[0].time).toMatch(
      /^\d{2}:\d{2} (thứ .+|chủ nhật) \d{2}\/\d{2}$/,
    )
  })

  it('shows the proposed specialist’s rating on the confirm card, with a decimal comma', async () => {
    mocks.list.mockResolvedValue({
      items: [
        { ...item, ratingAggregate: { averageRating: 4.8, ratingCount: 23 } },
      ],
    })
    const offer = mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    const confirm = offer.spec()?.body
    if (confirm?.kind !== 'confirm') throw new Error('confirm expected')
    expect(confirm.rows).toContainEqual({
      term: 'Đánh giá',
      detail: '★ 4,8 · 23 đánh giá',
    })
  })

  it('"Nhờ Mầm giúp" brings the offer back after "Để sau", as a two-choice ask', async () => {
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressButton(offer.spec(), 'Để sau')
    expect(offer.spec()).toBeNull()
    await act(async () => offer.hook().askHelp?.())
    expect(offer.spec()?.text).toBe('Bạn muốn Mầm giúp gì nè?')
    expect(buttonsOf(offer.spec()).map((b) => [b.label, b.href])).toEqual([
      ['Đặt lịch với chuyên gia', undefined],
      ['Làm các việc còn lại trong kế hoạch', TASKS_HREF],
      ['Để sau', undefined],
    ])
    await pressButton(offer.spec(), 'Đặt lịch với chuyên gia')
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Tìm lịch trống giúp bạn nhé?')
    expect(
      localStorage.getItem('mentalbridge_mam_assist-later-specialists:acct-1'),
    ).toBe('')
  })

  it('"Để sau" on the two-choice ask silences the day again', async () => {
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await act(async () => offer.hook().askHelp?.())
    await pressButton(offer.spec(), 'Để sau')
    expect(offer.spec()).toBeNull()
  })

  it('"?mam=book" (askBook) starts the booking ask again after "Để sau"', async () => {
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressButton(offer.spec(), 'Để sau')
    await act(async () => offer.hook().askBook?.())
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Tìm lịch trống giúp bạn nhé?')
  })

  it('shows at most three slots, in the server order', async () => {
    mocks.list.mockResolvedValue({
      items: [
        {
          ...item,
          selectableSlots: ['a', 'b', 'c', 'd'].map((id) => ({ ...slot, id })),
        },
      ],
    })
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Ngày mai')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    expect(body.rows.map((row) => row.id)).toEqual(['a', 'b', 'c'])
  })

  it('shows a one-line teaser to a free user and no search', async () => {
    mocks.credits.mockResolvedValue(FREE)
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec()).map((b) => [b.label, b.href])).toEqual([
      ['Xem gói Plus', '/subscription'],
      ['Để sau', undefined],
    ])
    expect(mocks.list).not.toHaveBeenCalled()
  })

  it('offers nothing when the plan cannot be read (an outage is never free)', async () => {
    mocks.credits.mockRejectedValue(new Error('down'))
    const offer = mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('offers nothing while a safety surface or any suppression is active', async () => {
    const hide = renderHook(() => useMamSuppress(true, 'hide'))
    const offer = mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(offer.spec()).toBeNull()
    expect(mocks.credits).not.toHaveBeenCalled()
    hide.unmount()
    await waitForKind(offer.spec, 'choices')
  })

  it('"Để sau" silences the offer for the day, per account, and it stays gone on a new visit', async () => {
    const first = mountOffer(() => useSpecialistAssist())
    await waitForKind(first.spec, 'choices')
    await pressButton(first.spec(), 'Để sau')
    expect(first.spec()).toBeNull()
    first.unmount()
    const again = mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(again.spec()).toBeNull()
    expect(
      localStorage.getItem('mentalbridge_mam_assist-later-specialists:acct-1'),
    ).not.toBeNull()
  })

  it('writes nothing before the confirm button, then books once with an idempotency key', async () => {
    const moments: unknown[] = []
    const on = (event: Event) => moments.push((event as CustomEvent).detail)
    window.addEventListener(MAM_MOMENT_EVENT, on)
    const booked = vi.fn()
    const offer = mountOffer(() => useSpecialistAssist({ onBooked: booked }))
    await toConfirm(offer)
    expect(mocks.request).not.toHaveBeenCalled()
    const confirm = offer.spec()?.body
    if (confirm?.kind !== 'confirm') throw new Error('confirm expected')
    expect(confirm.rows.map((row) => row.term)).toEqual([
      'Chuyên gia',
      'Đánh giá',
      'Thời gian',
      'Hình thức',
      'Buổi trong gói',
      'Lịch đang giữ',
    ])
    expect(confirm.rows[1].detail).toBe('Chưa có đánh giá')
    expect(confirm.rows[4].detail).toBe('Dùng 1 buổi · còn 3')
    await pressButton(offer.spec(), 'Đặt giúp mình')
    expect(mocks.detail).toHaveBeenCalledWith('sp-1', expect.any(Object))
    expect(mocks.request).toHaveBeenCalledTimes(1)
    expect(mocks.request).toHaveBeenCalledWith(
      'slot-1',
      'IN_APP_CHAT',
      expect.stringMatching(/^assist-/),
      undefined,
      undefined,
      undefined,
    )
    expect(moments).toEqual([
      expect.objectContaining({
        kind: 'booking-requested',
        key: 'requested:appt-1',
      }),
    ])
    expect(booked).toHaveBeenCalled()
    expect(offer.spec()).toBeNull()
    window.removeEventListener(MAM_MOMENT_EVENT, on)
  })

  it('re-reads the slot at confirm and reloads the list when it is gone', async () => {
    const offer = mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    mocks.detail.mockResolvedValue({ ...item, selectableSlots: [] })
    await pressButton(offer.spec(), 'Đặt giúp mình')
    expect(mocks.request).not.toHaveBeenCalled()
    await waitForKind(offer.spec, 'slots')
    expect(offer.spec()?.text).toBe(GONE_COPY)
    expect(mocks.list).toHaveBeenCalledTimes(2)
  })

  it.each(['APPOINTMENT_SLOT_UNAVAILABLE', 'APPOINTMENT_SLOT_STALE'])(
    'maps %s from the write to the gone copy and reloads the list',
    async (code) => {
      mocks.request.mockRejectedValue(api(code))
      const offer = mountOffer(() => useSpecialistAssist())
      await toConfirm(offer)
      await pressButton(offer.spec(), 'Đặt giúp mình')
      await waitForKind(offer.spec, 'slots')
      expect(offer.spec()?.text).toBe(GONE_COPY)
      expect(mocks.list).toHaveBeenCalledTimes(2)
    },
  )

  it('reuses the appointments page copy for the reservation limit, without a retry', async () => {
    mocks.request.mockRejectedValue(
      api('APPOINTMENT_RESERVATION_LIMIT_REACHED'),
    )
    const offer = mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đặt giúp mình')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toMatch(/giới hạn lịch đang chờ/)
    expect(buttonsOf(offer.spec()).map((b) => b.label)).toEqual([
      'Chọn giờ khác',
      'Để sau',
    ])
  })

  it('a network failure offers "Thử lại" with the same idempotency key', async () => {
    mocks.request.mockRejectedValueOnce(new Error('offline'))
    const offer = mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đặt giúp mình')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toBe(NETWORK_COPY)
    await pressButton(offer.spec(), 'Thử lại')
    expect(mocks.request).toHaveBeenCalledTimes(2)
    expect(mocks.request.mock.calls[0][2]).toBe(mocks.request.mock.calls[1][2])
  })

  it('refuses before the write when no credit is left', async () => {
    mocks.credits.mockResolvedValue({
      ...(PLUS as object),
      balance: { available: 0 },
    })
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    await act(async () => body.rows[0].onPick())
    expect(offer.spec()?.text).toMatch(/Không còn buổi tư vấn/)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('an empty day says so and offers the other days again', async () => {
    mocks.list.mockResolvedValue({ items: [{ ...item, selectableSlots: [] }] })
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await act(async () => {})
    expect(offer.spec()?.text).toMatch(/Ngày này chưa có lịch trống/)
    expect(offer.spec()?.body.kind).toBe('choices')
  })

  it('a failed list read says so and retries', async () => {
    mocks.list.mockRejectedValueOnce(new Error('offline'))
    const offer = mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Thử lại')
    await waitForKind(offer.spec, 'slots')
  })
})
