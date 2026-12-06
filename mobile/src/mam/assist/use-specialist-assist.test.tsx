// Ported from mentalbridge/features/mam/assist/use-specialist-assist.test.tsx; keep in sync.
import { act, renderHook } from '@testing-library/react-native'

import { mamMomentBus, type MamMoment } from '../core/mam-moments'
import { useMamSuppress } from '../core/mam-suppression'
import { GONE_COPY, NETWORK_COPY } from './assist-slot-flow'
import {
  FREE,
  PLUS,
  apiError,
  assistApi,
  buttonsOf,
  mountOffer,
  pressButton,
  pressChip,
  resetAssist,
  silenceOf,
  waitForKind,
  type Offer,
} from './assist-test-kit'
import { useSpecialistAssist } from './use-specialist-assist'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))
jest.mock('./assist-api', () => ({
  useAssistApi: () => jest.requireActual('./assist-test-kit').assistApi.current,
}))

const api = () => assistApi.current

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
  resetAssist()
  api().credits.mockResolvedValue(PLUS)
  api().latestEvaluationId.mockResolvedValue('eval-1')
  api().specialists.mockResolvedValue({ items: [item] } as never)
  api().specialist.mockResolvedValue(item as never)
  api().request.mockResolvedValue({ id: 'appt-1' } as never)
})
afterEach(() => jest.clearAllMocks())

async function toConfirm(offer: Offer) {
  await waitForKind(offer.spec, 'choices')
  await pressChip(offer.spec(), 'Hôm nay')
  await waitForKind(offer.spec, 'slots')
  const body = offer.spec()?.body
  if (body?.kind !== 'slots') throw new Error('slots expected')
  await act(async () => body.rows[0]?.onPick())
  expect(offer.spec()?.body.kind).toBe('confirm')
}

describe('useSpecialistAssist', () => {
  it('offers the slot search to a paid user, with the server discovery and the screened evaluation', async () => {
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Tìm lịch trống giúp bạn nhé?')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'slots')
    expect(api().specialists).toHaveBeenCalledWith(
      expect.objectContaining({ supportEvaluationId: 'eval-1', limit: 10 }),
    )
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    expect(body.rows).toHaveLength(1)
    expect(body.rows[0]).toMatchObject({ title: 'ThS. An' })
    expect(body.rows[0]?.time).toMatch(
      /^\d{2}:\d{2} (thứ|chủ nhật).* \d{2}\/\d{2}$/,
    )
  })

  it('falls back to the neutral list when no evaluation can be read', async () => {
    api().latestEvaluationId.mockRejectedValue(new Error('down'))
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'slots')
    expect(api().specialists.mock.calls[0]?.[0]).not.toHaveProperty(
      'supportEvaluationId',
    )
  })

  it('shows at most three slots, in the server order', async () => {
    api().specialists.mockResolvedValue({
      items: [
        {
          ...item,
          selectableSlots: ['a', 'b', 'c', 'd'].map((id) => ({ ...slot, id })),
        },
      ],
    } as never)
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Ngày mai')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    expect(body.rows.map((row) => row.id)).toEqual(['a', 'b', 'c'])
  })

  it('shows a one-line teaser to a free user and no search', async () => {
    api().credits.mockResolvedValue(FREE)
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec()).map((b) => [b.label, b.href])).toEqual([
      ['Xem gói Plus', '/subscription'],
      ['Để sau', undefined],
    ])
    expect(api().specialists).not.toHaveBeenCalled()
  })

  it('offers nothing when the plan cannot be read (an outage is never free)', async () => {
    api().credits.mockRejectedValue(new Error('down'))
    const offer = await mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('offers nothing while the screen is not the plain list', async () => {
    const offer = await mountOffer(() =>
      useSpecialistAssist({ enabled: false }),
    )
    await act(async () => {})
    expect(offer.spec()).toBeNull()
    expect(api().credits).not.toHaveBeenCalled()
  })

  it('offers nothing while a safety surface or any suppression is active', async () => {
    const hide = await renderHook(() => useMamSuppress(true, 'hide'))
    const offer = await mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(offer.spec()).toBeNull()
    expect(api().credits).not.toHaveBeenCalled()
    await hide.unmount()
    await waitForKind(offer.spec, 'choices')
  })

  it('"Để sau" silences the offer for the day, per account, and it stays gone on a new visit', async () => {
    const first = await mountOffer(() => useSpecialistAssist())
    await waitForKind(first.spec, 'choices')
    await pressButton(first.spec(), 'Để sau')
    expect(first.spec()).toBeNull()
    await first.unmount()
    const again = await mountOffer(() => useSpecialistAssist())
    await act(async () => {})
    expect(again.spec()).toBeNull()
    expect(silenceOf('specialists')).not.toBeNull()
  })

  it('writes nothing before the confirm button, then books once with an idempotency key', async () => {
    const moments: MamMoment[] = []
    const stop = mamMomentBus.subscribe((moment) => moments.push(moment))
    const booked = jest.fn()
    const offer = await mountOffer(() =>
      useSpecialistAssist({ onBooked: booked }),
    )
    await toConfirm(offer)
    expect(api().request).not.toHaveBeenCalled()
    const confirm = offer.spec()?.body
    if (confirm?.kind !== 'confirm') throw new Error('confirm expected')
    expect(confirm.rows.map((row) => row.term)).toEqual([
      'Chuyên gia',
      'Thời gian',
      'Hình thức',
      'Buổi trong gói',
      'Lịch đang giữ',
    ])
    expect(confirm.rows[3]?.detail).toBe('Dùng 1 buổi · còn 3')
    await pressButton(offer.spec(), 'Đặt giúp mình')
    expect(api().specialist).toHaveBeenCalledWith('sp-1', expect.any(Object))
    expect(api().request).toHaveBeenCalledTimes(1)
    expect(api().request).toHaveBeenCalledWith(
      { slotId: 'slot-1', modality: 'IN_APP_CHAT' },
      expect.stringMatching(/^assist-/),
    )
    expect(moments).toEqual([
      expect.objectContaining({
        kind: 'booking-requested',
        key: 'requested:appt-1',
      }),
    ])
    expect(booked).toHaveBeenCalled()
    expect(offer.spec()).toBeNull()
    stop()
  })

  it('carries the plan action that sent the user here', async () => {
    const offer = await mountOffer(() =>
      useSpecialistAssist({ originatingPlanActionId: 'action-1' }),
    )
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đặt giúp mình')
    expect(api().request).toHaveBeenCalledWith(
      expect.objectContaining({ originatingPlanActionId: 'action-1' }),
      expect.any(String),
    )
  })

  it('re-reads the slot at confirm and reloads the list when it is gone', async () => {
    const offer = await mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    api().specialist.mockResolvedValue({
      ...item,
      selectableSlots: [],
    } as never)
    await pressButton(offer.spec(), 'Đặt giúp mình')
    expect(api().request).not.toHaveBeenCalled()
    await waitForKind(offer.spec, 'slots')
    expect(offer.spec()?.text).toBe(GONE_COPY)
    expect(api().specialists).toHaveBeenCalledTimes(2)
  })

  it.each(['APPOINTMENT_SLOT_UNAVAILABLE', 'APPOINTMENT_SLOT_STALE'])(
    'maps %s from the write to the gone copy and reloads the list',
    async (code) => {
      api().request.mockRejectedValue(apiError(code))
      const offer = await mountOffer(() => useSpecialistAssist())
      await toConfirm(offer)
      await pressButton(offer.spec(), 'Đặt giúp mình')
      await waitForKind(offer.spec, 'slots')
      expect(offer.spec()?.text).toBe(GONE_COPY)
      expect(api().specialists).toHaveBeenCalledTimes(2)
    },
  )

  it('reuses the appointments page copy for the reservation limit, without a retry', async () => {
    api().request.mockRejectedValue(
      apiError('APPOINTMENT_RESERVATION_LIMIT_REACHED'),
    )
    const offer = await mountOffer(() => useSpecialistAssist())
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
    api().request.mockRejectedValueOnce(new Error('offline'))
    const offer = await mountOffer(() => useSpecialistAssist())
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Đặt giúp mình')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toBe(NETWORK_COPY)
    await pressButton(offer.spec(), 'Thử lại')
    expect(api().request).toHaveBeenCalledTimes(2)
    expect(api().request.mock.calls[0]?.[1]).toBe(
      api().request.mock.calls[1]?.[1],
    )
  })

  it('refuses before the write when no credit is left', async () => {
    api().credits.mockResolvedValue({
      ...(PLUS as object),
      balance: { available: 0 },
    } as never)
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'slots')
    const body = offer.spec()?.body
    if (body?.kind !== 'slots') throw new Error('slots expected')
    await act(async () => body.rows[0]?.onPick())
    expect(offer.spec()?.text).toMatch(/Không còn buổi tư vấn/)
    expect(api().request).not.toHaveBeenCalled()
  })

  it('an empty day says so and offers the other days again', async () => {
    api().specialists.mockResolvedValue({
      items: [{ ...item, selectableSlots: [] }],
    } as never)
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await act(async () => {})
    expect(offer.spec()?.text).toMatch(/Ngày này chưa có lịch trống/)
    expect(offer.spec()?.body.kind).toBe('choices')
  })

  it('a failed list read says so and retries', async () => {
    api().specialists.mockRejectedValueOnce(new Error('offline'))
    const offer = await mountOffer(() => useSpecialistAssist())
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), 'Hôm nay')
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Thử lại')
    await waitForKind(offer.spec, 'slots')
  })
})
