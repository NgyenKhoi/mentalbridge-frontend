import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Appointment } from '@/lib/consultation/consultation-validation'
import { useMamSuppress } from '../mam-suppression'
import {
  FREE,
  PLUS,
  api,
  buttonsOf,
  mountOffer,
  pressButton,
  resetAssist,
  waitForKind,
} from './assist-test-kit'
import { useAppointmentAssist } from './use-appointment-assist'

const mocks = vi.hoisted(() => ({
  credits: vi.fn(),
  list: vi.fn(),
  request: vi.fn(),
  rating: vi.fn(),
  saveRating: vi.fn(),
  detail: vi.fn(),
}))
vi.mock('../MamDockSlot', async (original) => ({
  ...(await original<typeof import('../MamDockSlot')>()),
  useMamAccountId: () => 'acct-1',
}))
vi.mock('@/features/service-credits/api/browser-client', () => ({
  browserServiceCredits: { get: mocks.credits },
}))
vi.mock('@/features/specialist-discovery/api/browser-client', () => ({
  specialistDiscoveryBrowserClient: { detail: mocks.detail },
}))
vi.mock('@/features/appointments/api/browser-client', () => ({
  appointmentBrowserClient: {
    list: mocks.list,
    request: mocks.request,
    rating: mocks.rating,
    saveRating: mocks.saveRating,
  },
}))

const hours = (count: number) =>
  new Date(Date.now() + count * 3_600_000).toISOString()
const appointment = (over: Partial<Appointment>): Appointment =>
  ({
    id: 'a1',
    status: 'CONFIRMED',
    specialistAccountId: 'sp-1',
    specialistDisplayName: 'ThS. An',
    scheduledStartAt: hours(5),
    scheduledEndAt: hours(6),
    timezone: 'Asia/Ho_Chi_Minh',
    modality: 'IN_APP_CHAT',
    version: 3,
    originatingPlanActionId: null,
    ...over,
  }) as Appointment

const slot = {
  id: 'slot-9',
  specialistAccountId: 'sp-1',
  startAt: hours(72),
  endAt: hours(73),
  timezone: 'Asia/Ho_Chi_Minh',
  modality: 'IN_APP_VIDEO',
  version: 1,
}
const item = {
  specialistAccountId: 'sp-1',
  displayName: 'ThS. An',
  selectableSlots: [slot],
}

beforeEach(() => {
  mocks.credits.mockResolvedValue(PLUS)
  mocks.detail.mockResolvedValue(item)
  mocks.request.mockResolvedValue({ id: 'a2' })
  mocks.saveRating.mockResolvedValue({ rating: 4 })
  mocks.rating.mockRejectedValue(api('RATING_NOT_FOUND', 404))
})
afterEach(() => {
  resetAssist()
  vi.clearAllMocks()
})

const offerFor = (
  focused: Appointment | undefined,
  appointments: Appointment[] = focused ? [focused] : [],
) =>
  mountOffer(() =>
    useAppointmentAssist({ appointments, focused, loaded: true }),
  )

describe('useAppointmentAssist: prep before a near session (list)', () => {
  it('offers the brief for a confirmed session within 24 h and only navigates', async () => {
    const offer = offerFor(undefined, [appointment({})])
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe(
      'Còn 5 giờ tới buổi với ThS. An. Mình chuẩn bị tóm tắt trước buổi nhé?',
    )
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Chuẩn bị ngay',
      href: '/appointments/a1',
    })
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it.each([
    ['more than 24 h away', appointment({ scheduledStartAt: hours(30) })],
    ['not yet confirmed', appointment({ status: 'REQUESTED' })],
  ])('makes no offer for a session %s', async (_name, item) => {
    const offer = offerFor(undefined, [item])
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('"Để sau" silences it for the day', async () => {
    const first = offerFor(undefined, [appointment({})])
    await waitForKind(first.spec, 'choices')
    await pressButton(first.spec(), 'Để sau')
    expect(first.spec()).toBeNull()
    first.unmount()
    const again = offerFor(undefined, [appointment({})])
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })

  it('stays quiet while a safety surface is up', async () => {
    renderHook(() => useMamSuppress(true, 'hide'))
    const offer = offerFor(undefined, [appointment({})])
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })
})

describe('useAppointmentAssist: a different time (detail)', () => {
  const upcoming = appointment({
    status: 'REQUESTED',
    scheduledStartAt: hours(48),
    scheduledEndAt: hours(49),
  })

  async function toConfirm(offer: ReturnType<typeof offerFor>) {
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Muốn đổi giờ với ThS. An?')
    await pressButton(offer.spec(), 'Xem giờ khác')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    await act(async () => body.rows[0].onPick())
    expect(offer.spec()?.body.kind).toBe('confirm')
  }

  it('shows the old and the new time and writes only after "Đổi giờ"', async () => {
    mocks.list.mockResolvedValue({
      items: [upcoming],
      generatedAt: new Date().toISOString(),
    })
    const offer = offerFor(upcoming)
    await toConfirm(offer)
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.rows.map((row) => row.term)).toEqual([
      'Chuyên gia',
      'Giờ cũ',
      'Giờ mới',
      'Hình thức',
    ])
    expect(mocks.request).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(mocks.request).toHaveBeenCalledWith(
      'slot-9',
      'IN_APP_VIDEO',
      expect.stringMatching(/^assist-/),
      'a1',
      3,
      undefined,
    )
    expect(offer.spec()?.text).toMatch(/Đã gửi yêu cầu đổi lịch/)
  })

  it('warns once when the session crossed the 24 h line since the offer, and needs a second press', async () => {
    const late = appointment({ scheduledStartAt: hours(10) })
    mocks.list.mockResolvedValue({
      items: [late],
      generatedAt: new Date().toISOString(),
    })
    const offer = offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(mocks.request).not.toHaveBeenCalled()
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.warning).toMatch(/dưới 24 giờ/)
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(mocks.request).toHaveBeenCalledTimes(1)
  })

  it('stops with the page copy when the appointment can no longer be changed', async () => {
    mocks.list.mockResolvedValue({
      items: [appointment({ status: 'CANCELLED' })],
      generatedAt: new Date().toISOString(),
    })
    const offer = offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toBe('Lịch hẹn này không còn có thể đổi.')
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('reloads the slot list when the slot was taken', async () => {
    mocks.list.mockResolvedValue({
      items: [upcoming],
      generatedAt: new Date().toISOString(),
    })
    mocks.request.mockRejectedValue(api('APPOINTMENT_SLOT_UNAVAILABLE'))
    const offer = offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    await waitForKind(offer.spec, 'slots')
    expect(offer.spec()?.text).toBe(
      'Khung giờ vừa có người đặt, chọn giờ khác nhé.',
    )
    expect(mocks.detail).toHaveBeenCalledTimes(3)
  })

  it('shows a free user only the teaser', async () => {
    mocks.credits.mockResolvedValue(FREE)
    const offer = offerFor(upcoming)
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
  })

  it('makes no change offer within 24 h', async () => {
    const offer = offerFor(appointment({ scheduledStartAt: hours(20) }))
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })
})

describe('useAppointmentAssist: a quick rating (detail)', () => {
  const done = appointment({ status: 'COMPLETED', scheduledStartAt: hours(-3) })

  it('asks for stars when no rating exists, and sends only after "Gửi"', async () => {
    const offer = offerFor(done)
    await waitForKind(offer.spec, 'stars')
    expect(offer.spec()?.text).toBe('Buổi với ThS. An thế nào? Chấm nhanh nhé.')
    // "Gửi" waits for a star.
    expect(buttonsOf(offer.spec())[0].disabled).toBe(true)
    await pressButton(offer.spec(), 'Gửi')
    expect(mocks.saveRating).not.toHaveBeenCalled()
    const body = offer.spec()?.body
    if (body?.kind !== 'stars') throw new Error('stars expected')
    await act(async () => body.onChange(4))
    expect(buttonsOf(offer.spec())[0].disabled).toBeFalsy()
    await pressButton(offer.spec(), 'Gửi')
    expect(mocks.saveRating).toHaveBeenCalledWith('a1', 4)
    expect(offer.spec()?.text).toBe('Cảm ơn bạn, Mầm ghi lại rồi nè.')
    expect(offer.spec()?.motion).toEqual({ loop: 'gentle', shot: 'nod' })
  })

  it('says the rating changed elsewhere on a 409', async () => {
    mocks.saveRating.mockRejectedValue(api('RATING_VERSION_MISMATCH', 409))
    const offer = offerFor(done)
    await waitForKind(offer.spec, 'stars')
    const body = offer.spec()?.body
    if (body?.kind !== 'stars') throw new Error('stars expected')
    await act(async () => body.onChange(5))
    await pressButton(offer.spec(), 'Gửi')
    expect(offer.spec()?.text).toBe('Đánh giá đã thay đổi ở nơi khác.')
  })

  it('keeps the stars and says to retry on another failure', async () => {
    mocks.saveRating.mockRejectedValue(new Error('offline'))
    const offer = offerFor(done)
    await waitForKind(offer.spec, 'stars')
    const body = offer.spec()?.body
    if (body?.kind !== 'stars') throw new Error('stars expected')
    await act(async () => body.onChange(2))
    await pressButton(offer.spec(), 'Gửi')
    const after = offer.spec()?.body
    if (after?.kind !== 'stars') throw new Error('stars expected')
    expect(after.error).toBe('Chưa lưu được, thử lại nhé.')
    expect(after.value).toBe(2)
  })

  it('makes no offer when a rating already exists', async () => {
    mocks.rating.mockResolvedValue({ rating: 5 })
    const offer = offerFor(done)
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })
})
