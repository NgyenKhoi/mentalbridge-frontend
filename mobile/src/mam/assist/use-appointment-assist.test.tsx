// Ported from mentalbridge/features/mam/assist/use-appointment-assist.test.tsx; keep in sync.
import { act, renderHook } from '@testing-library/react-native'

import type { Appointment } from '@/appointments/appointment-contract'

import { useMamSuppress } from '../core/mam-suppression'
import {
  FREE,
  PLUS,
  apiError,
  assistApi,
  buttonsOf,
  mountOffer,
  pressButton,
  resetAssist,
  waitForKind,
  type Offer,
} from './assist-test-kit'
import { useAppointmentAssist } from './use-appointment-assist'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))
jest.mock('./assist-api', () => ({
  useAssistApi: () => jest.requireActual('./assist-test-kit').assistApi.current,
}))

const api = () => assistApi.current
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

const onOpen = jest.fn()
beforeEach(() => {
  resetAssist()
  api().credits.mockResolvedValue(PLUS)
  api().specialist.mockResolvedValue(item as never)
  api().request.mockResolvedValue({ id: 'a2' } as never)
  api().saveRating.mockResolvedValue({ rating: 4 })
  api().rating.mockRejectedValue(apiError('RATING_NOT_FOUND', 404))
})
afterEach(() => jest.clearAllMocks())

const offerFor = (
  focused: Appointment | undefined,
  appointments: Appointment[] = focused ? [focused] : [],
) =>
  mountOffer(() =>
    useAppointmentAssist({ appointments, focused, loaded: true, onOpen }),
  )

describe('useAppointmentAssist: prep before a near session (list)', () => {
  it('offers the brief for a confirmed session within 24 h and only opens its detail', async () => {
    const offer = await offerFor(undefined, [appointment({})])
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe(
      'Còn 5 giờ tới buổi với ThS. An. Mình chuẩn bị tóm tắt trước buổi nhé?',
    )
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Chuẩn bị ngay',
    })
    await pressButton(offer.spec(), 'Chuẩn bị ngay')
    expect(onOpen).toHaveBeenCalledWith('a1')
    expect(api().request).not.toHaveBeenCalled()
  })

  it.each([
    ['more than 24 h away', appointment({ scheduledStartAt: hours(30) })],
    ['not yet confirmed', appointment({ status: 'REQUESTED' })],
  ])('makes no offer for a session %s', async (_name, session) => {
    const offer = await offerFor(undefined, [session])
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('makes no offer before the list has been read', async () => {
    const offer = await mountOffer(() =>
      useAppointmentAssist({
        appointments: [appointment({})],
        focused: undefined,
        loaded: false,
        onOpen,
      }),
    )
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('"Để sau" silences it for the day', async () => {
    const first = await offerFor(undefined, [appointment({})])
    await waitForKind(first.spec, 'choices')
    await pressButton(first.spec(), 'Để sau')
    expect(first.spec()).toBeNull()
    await first.unmount()
    const again = await offerFor(undefined, [appointment({})])
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })

  it('stays quiet while a safety surface is up', async () => {
    await renderHook(() => useMamSuppress(true, 'hide'))
    const offer = await offerFor(undefined, [appointment({})])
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

  async function toConfirm(offer: Offer) {
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Muốn đổi giờ với ThS. An?')
    await pressButton(offer.spec(), 'Xem giờ khác')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    await act(async () => body.rows[0]?.onPick())
    expect(offer.spec()?.body.kind).toBe('confirm')
  }

  it('shows the old and the new time and writes only after "Đổi giờ"', async () => {
    api().appointments.mockResolvedValue({
      items: [upcoming],
      generatedAt: new Date().toISOString(),
    } as never)
    const onChanged = jest.fn()
    const offer = await mountOffer(() =>
      useAppointmentAssist({
        appointments: [upcoming],
        focused: upcoming,
        loaded: true,
        onOpen,
        onChanged,
      }),
    )
    await toConfirm(offer)
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.rows.map((row) => row.term)).toEqual([
      'Chuyên gia',
      'Giờ cũ',
      'Giờ mới',
      'Hình thức',
    ])
    expect(api().request).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(api().request).toHaveBeenCalledWith(
      {
        slotId: 'slot-9',
        modality: 'IN_APP_VIDEO',
        replacesAppointmentId: 'a1',
      },
      expect.stringMatching(/^assist-/),
      3,
    )
    expect(onChanged).toHaveBeenCalled()
    expect(offer.spec()?.text).toMatch(/Đã gửi yêu cầu đổi lịch/)
  })

  it('warns once when the session crossed the 24 h line since the offer, and needs a second press', async () => {
    const late = appointment({ scheduledStartAt: hours(10) })
    api().appointments.mockResolvedValue({
      items: [late],
      generatedAt: new Date().toISOString(),
    } as never)
    const offer = await offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(api().request).not.toHaveBeenCalled()
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.warning).toMatch(/dưới 24 giờ/)
    await pressButton(offer.spec(), 'Đổi giờ')
    expect(api().request).toHaveBeenCalledTimes(1)
  })

  it('stops with the page copy when the appointment can no longer be changed', async () => {
    api().appointments.mockResolvedValue({
      items: [appointment({ status: 'CANCELLED' })],
      generatedAt: new Date().toISOString(),
    } as never)
    const offer = await offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toBe('Lịch hẹn này không còn có thể đổi.')
    expect(api().request).not.toHaveBeenCalled()
  })

  it('reloads the slot list when the slot was taken', async () => {
    api().appointments.mockResolvedValue({
      items: [upcoming],
      generatedAt: new Date().toISOString(),
    } as never)
    api().request.mockRejectedValue(apiError('APPOINTMENT_SLOT_UNAVAILABLE'))
    const offer = await offerFor(upcoming)
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đổi giờ')
    await waitForKind(offer.spec, 'slots')
    expect(offer.spec()?.text).toBe(
      'Khung giờ vừa có người đặt, chọn giờ khác nhé.',
    )
    expect(api().specialist).toHaveBeenCalledTimes(3)
  })

  it('shows a free user only the teaser', async () => {
    api().credits.mockResolvedValue(FREE)
    const offer = await offerFor(upcoming)
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
  })

  it('makes no change offer within 24 h', async () => {
    const offer = await offerFor(appointment({ scheduledStartAt: hours(20) }))
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })
})

describe('useAppointmentAssist: a quick rating (detail)', () => {
  const done = appointment({ status: 'COMPLETED', scheduledStartAt: hours(-3) })

  it('asks for stars when no rating exists, and sends only after "Gửi"', async () => {
    const offer = await offerFor(done)
    await waitForKind(offer.spec, 'stars')
    expect(offer.spec()?.text).toBe('Buổi với ThS. An thế nào? Chấm nhanh nhé.')
    // "Gửi" waits for a star.
    expect(buttonsOf(offer.spec())[0]?.disabled).toBe(true)
    await pressButton(offer.spec(), 'Gửi')
    expect(api().saveRating).not.toHaveBeenCalled()
    const body = offer.spec()?.body
    if (body?.kind !== 'stars') throw new Error('stars expected')
    await act(async () => body.onChange(4))
    expect(buttonsOf(offer.spec())[0]?.disabled).toBeFalsy()
    await pressButton(offer.spec(), 'Gửi')
    expect(api().saveRating).toHaveBeenCalledWith('a1', 4)
    expect(offer.spec()?.text).toBe('Cảm ơn bạn, Mầm ghi lại rồi nè.')
    expect(offer.spec()?.motion).toEqual({ loop: 'gentle', shot: 'nod' })
  })

  it('says the rating changed elsewhere on a 409', async () => {
    api().saveRating.mockRejectedValue(apiError('RATING_VERSION_MISMATCH', 409))
    const offer = await offerFor(done)
    await waitForKind(offer.spec, 'stars')
    const body = offer.spec()?.body
    if (body?.kind !== 'stars') throw new Error('stars expected')
    await act(async () => body.onChange(5))
    await pressButton(offer.spec(), 'Gửi')
    expect(offer.spec()?.text).toBe('Đánh giá đã thay đổi ở nơi khác.')
  })

  it('keeps the stars and says to retry on another failure', async () => {
    api().saveRating.mockRejectedValue(new Error('offline'))
    const offer = await offerFor(done)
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
    api().rating.mockResolvedValue({ rating: 5 })
    const offer = await offerFor(done)
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })
})
