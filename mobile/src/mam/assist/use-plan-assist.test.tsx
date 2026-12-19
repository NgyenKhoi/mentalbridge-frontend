// Ported from mentalbridge/features/mam/assist/use-plan-assist.test.tsx; keep in sync.
import { act, renderHook } from '@testing-library/react-native'
import { router } from 'expo-router'

import {
  nativeOccurrence,
  nativePlan,
} from '@/support-plan/native-plan-test-fixtures'
import type {
  ActionOccurrence,
  CanonicalSupportPlan,
} from '@/support-plan/support-plan-action-contract'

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
  silenceOf,
  waitForKind,
} from './assist-test-kit'
import { shortestOpenToday, useSupportPlanAssist } from './use-plan-assist'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useNavigation: () => {
    throw new Error('outside a navigator')
  },
}))
jest.mock('./assist-api', () => ({
  useAssistApi: () => jest.requireActual('./assist-test-kit').assistApi.current,
}))

const today = '2026-10-13'

function planWith(items: { id: string; minutes: number | null }[]) {
  const plan: CanonicalSupportPlan = nativePlan()
  const focus = plan.focuses[0]!
  const base = focus.actions[0]!
  focus.actions = items.map(({ id, minutes }) => ({
    ...base,
    actionId: id,
    actionType: 'RESOURCE',
    source: {
      ...base.source!,
      ownerDomain: 'CONTENT',
      sourceId: `res-${id}`,
      sourceRevision: '1',
    },
    presentation: { ...base.presentation, title: `Việc ${id}` },
    schedules: [{ ...base.schedules[0]!, estimatedDurationMinutes: minutes }],
  })) as typeof focus.actions
  return plan
}
const occurrence = (
  id: string,
  at: number,
  over: Partial<ActionOccurrence> = {},
): ActionOccurrence =>
  nativeOccurrence({
    occurrenceId: `o-${id}`,
    actionId: id,
    actionType: 'RESOURCE',
    scheduledAt: `2026-10-13T0${at}:00:00Z`,
    localDate: today,
    ...over,
  })

const plan = planWith([
  { id: 'a', minutes: 10 },
  { id: 'b', minutes: 5 },
  { id: 'c', minutes: null },
])
const open = [occurrence('a', 1), occurrence('b', 2), occurrence('c', 3)]

beforeEach(() => {
  resetAssist()
  assistApi.current.credits.mockResolvedValue(PLUS)
})
afterEach(() => jest.clearAllMocks())

describe('shortestOpenToday', () => {
  it('picks the shortest known duration and counts today’s open work', () => {
    const task = shortestOpenToday(plan, open, today)
    expect(task).toMatchObject({ open: 3, minutes: 5, canComplete: true })
    expect(task?.item.occurrence.occurrenceId).toBe('o-b')
    // A plan resource opens its own screen.
    expect(task?.destination).toEqual({
      pathname: '/(user)/resources/[resourceId]',
      params: { resourceId: 'res-b', date: today },
    })
  })

  it('takes the first in order when no duration is known, and skips finished rows', () => {
    const unknown = planWith([
      { id: 'a', minutes: null },
      { id: 'b', minutes: null },
    ])
    const rows = [
      occurrence('a', 1, { state: 'COMPLETED' }),
      occurrence('b', 2),
    ]
    const task = shortestOpenToday(unknown, rows, today)
    expect(task).toMatchObject({ open: 1, minutes: null })
    expect(task?.item.occurrence.occurrenceId).toBe('o-b')
  })

  it('never offers the 14-day review reminder', () => {
    const review = planWith([{ id: 'a', minutes: 5 }])
    review.focuses[0]!.actions[0]!.actionType = 'REASSESSMENT_SCREENING'
    expect(shortestOpenToday(review, [occurrence('a', 1)], today)).toBeNull()
  })

  it('is null when nothing is open today', () => {
    expect(
      shortestOpenToday(
        plan,
        [occurrence('a', 1, { state: 'SKIPPED' })],
        today,
      ),
    ).toBeNull()
    expect(
      shortestOpenToday(
        plan,
        [occurrence('a', 1, { localDate: '2026-10-14' })],
        today,
      ),
    ).toBeNull()
  })
})

describe('useSupportPlanAssist', () => {
  const complete = jest.fn()
  const reload = jest.fn()
  const offerFor = (occurrences: ActionOccurrence[] = open, ready = true) =>
    mountOffer(() =>
      useSupportPlanAssist({
        plan,
        occurrences,
        ready,
        today,
        complete,
        reload,
      }),
    )

  async function toConfirm(offer: Awaited<ReturnType<typeof offerFor>>) {
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Đánh dấu đã xong')
    expect(offer.spec()?.body.kind).toBe('confirm')
  }

  it('opens a check-in on the home screen without writing', async () => {
    const offer = await mountOffer(() =>
      useSupportPlanAssist({
        plan: nativePlan(),
        occurrences: [nativeOccurrence()],
        ready: true,
        today,
        complete,
        reload,
      }),
    )
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0]?.href).toBeUndefined()
    await pressButton(offer.spec(), 'Làm ngay')
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/(user)/user' }),
    )
    expect(complete).not.toHaveBeenCalled()
  })

  it('offers the shortest open activity to a paid user, "Làm ngay" only navigates', async () => {
    const offer = await offerFor()
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toBe(
      'Hôm nay còn 3 việc. Làm việc ngắn nhất cùng Mầm?',
    )
    const body = offer.spec()?.body
    if (body?.kind !== 'note') throw new Error('note expected')
    expect(body).toMatchObject({ title: 'Việc b', detail: 'Khoảng 5 phút' })
    expect(buttonsOf(offer.spec()).map((b) => b.label)).toEqual([
      'Làm ngay',
      'Đánh dấu đã xong',
      'Để sau',
    ])
    await pressButton(offer.spec(), 'Làm ngay')
    expect(router.push).toHaveBeenCalledTimes(1)
    expect(complete).not.toHaveBeenCalled()
  })

  it('writes nothing until "Xác nhận", then completes exactly that activity', async () => {
    complete.mockResolvedValue(undefined)
    const offer = await offerFor()
    await toConfirm(offer)
    expect(offer.spec()?.text).toBe('Đánh dấu “Việc b” là đã xong hôm nay?')
    expect(complete).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Xác nhận')
    expect(complete).toHaveBeenCalledTimes(1)
    expect(complete.mock.calls[0][0].occurrence.occurrenceId).toBe('o-b')
    expect(offer.spec()?.text).toBe('Đã đánh dấu xong.')
    expect(offer.spec()?.motion).toEqual({ loop: 'happy', shot: 'thumbs_up' })
  })

  it('"Chưa" goes back without a write', async () => {
    const offer = await offerFor()
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Chưa')
    expect(offer.spec()?.body.kind).toBe('note')
    expect(complete).not.toHaveBeenCalled()
  })

  it.each([409, 412])(
    'reloads on a version conflict (%i) and says the activity changed',
    async (status) => {
      complete.mockRejectedValue(
        apiError('OCCURRENCE_VERSION_CONFLICT', status),
      )
      const offer = await offerFor()
      await toConfirm(offer)
      await pressButton(offer.spec(), 'Xác nhận')
      expect(reload).toHaveBeenCalledTimes(1)
      expect(offer.spec()?.text).toBe(
        'Việc này vừa được cập nhật. Bạn xem lại danh sách nhé.',
      )
    },
  )

  it('keeps the confirm card and says to retry on another error', async () => {
    complete.mockRejectedValueOnce(new Error('offline'))
    complete.mockResolvedValueOnce(undefined)
    const offer = await offerFor()
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Xác nhận')
    const body = offer.spec()?.body
    if (body?.kind !== 'confirm') throw new Error('confirm expected')
    expect(body.error).toBe('Chưa lưu được, thử lại nhé.')
    expect(reload).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Thử lại')
    expect(complete).toHaveBeenCalledTimes(2)
    expect(offer.spec()?.text).toBe('Đã đánh dấu xong.')
  })

  it('shows a free user a one-line teaser', async () => {
    assistApi.current.credits.mockResolvedValue(FREE)
    const free = await offerFor()
    await waitForKind(free.spec, 'note')
    expect(buttonsOf(free.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
    expect(complete).not.toHaveBeenCalled()
  })

  it.each([
    [
      'unavailable (outage)',
      () => assistApi.current.credits.mockRejectedValue(new Error('down')),
    ],
    [
      'expired',
      () =>
        assistApi.current.credits.mockResolvedValue({
          ...PLUS,
          entitlementState: 'EXPIRED',
          supportPlanEnabled: false,
        }),
    ],
  ])('offers nothing while the plan is %s', async (_name, arrange) => {
    arrange()
    const quiet = await offerFor()
    await act(async () => {})
    expect(quiet.spec()).toBeNull()
  })

  it('makes no offer before the day’s activities are read, or with none open', async () => {
    const waiting = await offerFor(open, false)
    await act(async () => {})
    expect(waiting.spec()).toBeNull()
    await waiting.unmount()
    const none = await offerFor([])
    await act(async () => {})
    expect(none.spec()).toBeNull()
  })

  it('stays quiet under a safety surface, and "Để sau" silences it for the day', async () => {
    const hide = await renderHook(() => useMamSuppress(true, 'hide'))
    const quiet = await offerFor()
    await act(async () => {})
    expect(quiet.spec()).toBeNull()
    await hide.unmount()
    await waitForKind(quiet.spec, 'note')
    await pressButton(quiet.spec(), 'Để sau')
    expect(quiet.spec()).toBeNull()
    expect(silenceOf('support-plan')).not.toBeNull()
    await quiet.unmount()
    const again = await offerFor()
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })
})
