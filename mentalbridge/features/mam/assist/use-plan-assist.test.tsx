import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PlanAccessStatus } from '@/features/support-plan-access/plan-access'
import type {
  ActionOccurrence,
  SupportPlanV3,
} from '@/features/support-plan/api/support-plan-contract'
import {
  emotionOccurrenceFixture,
  nativeSupportPlanFixture,
} from '@/features/support-plan/testing/native-support-plan-fixture'
import { useMamSuppress } from '../mam-suppression'
import {
  api,
  buttonsOf,
  mountOffer,
  pressButton,
  resetAssist,
  waitForKind,
} from './assist-test-kit'
import { BOOK_HREF } from './assist-help'
import { shortestOpenToday, useSupportPlanAssist } from './use-plan-assist'

vi.mock('../MamDockSlot', async (original) => ({
  ...(await original<typeof import('../MamDockSlot')>()),
  useMamAccountId: () => 'acct-1',
}))

const today = '2026-10-13'

function planWith(items: { id: string; minutes: number | null }[]) {
  const plan: SupportPlanV3 = nativeSupportPlanFixture()
  const base = plan.focuses[0].actions[0]
  plan.focuses[0].actions = items.map(({ id, minutes }) => ({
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
    schedules: [{ ...base.schedules[0], estimatedDurationMinutes: minutes }],
  }))
  return plan
}
const occurrence = (
  id: string,
  at: number,
  over: Partial<ActionOccurrence> = {},
): ActionOccurrence => ({
  ...emotionOccurrenceFixture(),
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

afterEach(() => {
  resetAssist()
  vi.clearAllMocks()
})

describe('shortestOpenToday', () => {
  it('picks the shortest known duration and counts today’s open work', () => {
    const task = shortestOpenToday(plan, open, today)
    expect(task).toMatchObject({ open: 3, minutes: 5, canComplete: true })
    expect(task?.item.occurrence.occurrenceId).toBe('o-b')
    // A plan resource opens from its card on /resources.
    expect(task?.href).toBe('/resources?planAction=b#plan-resources')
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
  const complete = vi.fn()
  const reload = vi.fn()
  const offerFor = (
    status: PlanAccessStatus = 'paid',
    occurrences: ActionOccurrence[] = open,
    ready = true,
  ) =>
    mountOffer(() =>
      useSupportPlanAssist({
        status,
        plan,
        occurrences,
        ready,
        today,
        complete,
        reload,
      }),
    )

  async function toConfirm(offer: ReturnType<typeof offerFor>) {
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Đánh dấu đã xong')
    expect(offer.spec()?.body.kind).toBe('confirm')
  }

  it('opens a check-in dialog without writing and waits quietly for that activity', async () => {
    const openCheckIn = vi.fn()
    const offer = mountOffer(() =>
      useSupportPlanAssist({
        status: 'paid',
        plan: nativeSupportPlanFixture(),
        occurrences: [emotionOccurrenceFixture()],
        ready: true,
        today,
        complete,
        reload,
        openCheckIn,
      }),
    )
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0].href).toBeUndefined()
    await pressButton(offer.spec(), 'Làm ngay')
    expect(openCheckIn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ occurrence: emotionOccurrenceFixture() }),
    )
    expect(complete).not.toHaveBeenCalled()
    expect(offer.spec()).toBeNull()
  })

  it('offers the shortest open activity to a paid user, with "Làm ngay" as a plain link', async () => {
    const offer = offerFor()
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toBe(
      'Hôm nay còn 3 việc. Làm việc ngắn nhất cùng Mầm?',
    )
    const body = offer.spec()?.body
    if (body?.kind !== 'note') throw new Error('note expected')
    expect(body).toMatchObject({ title: 'Việc b', detail: 'Khoảng 5 phút' })
    const buttons = buttonsOf(offer.spec())
    expect(buttons.map((b) => b.label)).toEqual([
      'Làm ngay',
      'Đánh dấu đã xong',
      'Để sau',
    ])
    expect(buttons[0].onClick).toBeUndefined()
    expect(complete).not.toHaveBeenCalled()
  })

  it('writes nothing until "Xác nhận", then completes exactly that activity', async () => {
    complete.mockResolvedValue(undefined)
    const offer = offerFor()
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
    const offer = offerFor()
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Chưa')
    expect(offer.spec()?.body.kind).toBe('note')
    expect(complete).not.toHaveBeenCalled()
  })

  it('reloads on a version conflict (409) and says the activity changed', async () => {
    complete.mockRejectedValue(api('OCCURRENCE_VERSION_CONFLICT', 409))
    const offer = offerFor()
    await toConfirm(offer)
    await pressButton(offer.spec(), 'Xác nhận')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(offer.spec()?.text).toBe(
      'Việc này vừa được cập nhật. Bạn xem lại danh sách nhé.',
    )
  })

  it('keeps the confirm card and says to retry on another error', async () => {
    complete.mockRejectedValueOnce(new Error('offline'))
    complete.mockResolvedValueOnce(undefined)
    const offer = offerFor()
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

  it('shows a free user a one-line teaser, and nothing while the plan is unknown', async () => {
    const free = offerFor('free')
    await waitForKind(free.spec, 'note')
    expect(buttonsOf(free.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
    free.unmount()
    resetAssist()
    for (const status of ['loading', 'unavailable', 'expired'] as const) {
      const quiet = offerFor(status)
      await act(async () => {})
      expect(quiet.spec()).toBeNull()
      quiet.unmount()
    }
  })

  it('makes no offer before the day’s activities are read, or with none open', async () => {
    const waiting = offerFor('paid', open, false)
    await act(async () => {})
    expect(waiting.spec()).toBeNull()
    waiting.unmount()
    const none = offerFor('paid', [])
    await act(async () => {})
    expect(none.spec()).toBeNull()
  })

  it('stays quiet under a safety surface, and "Để sau" silences it for the day', async () => {
    const hide = renderHook(() => useMamSuppress(true, 'hide'))
    const quiet = offerFor()
    await act(async () => {})
    expect(quiet.spec()).toBeNull()
    hide.unmount()
    await waitForKind(quiet.spec, 'note')
    await pressButton(quiet.spec(), 'Để sau')
    expect(quiet.spec()).toBeNull()
    quiet.unmount()
    const again = offerFor()
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })

  it('"Nhờ Mầm giúp" brings the ask back after "Để sau", and "Làm các việc" opens the shortest task', async () => {
    const offer = offerFor()
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Để sau')
    expect(offer.spec()).toBeNull()
    await act(async () => offer.hook().askHelp?.())
    expect(offer.spec()?.text).toBe('Bạn muốn Mầm giúp gì nè?')
    expect(buttonsOf(offer.spec()).map((b) => [b.label, b.href])).toEqual([
      ['Đặt lịch với chuyên gia', BOOK_HREF],
      ['Làm các việc còn lại trong kế hoạch', undefined],
      ['Để sau', undefined],
    ])
    await pressButton(offer.spec(), 'Làm các việc còn lại trong kế hoạch')
    expect(offer.spec()?.text).toBe(
      'Hôm nay còn 3 việc. Làm việc ngắn nhất cùng Mầm?',
    )
    expect(
      localStorage.getItem('mentalbridge_mam_assist-later-support-plan:acct-1'),
    ).toBe('')
  })

  it('"?mam=tasks" (askTasks) reopens the task ask, or says the day is done', async () => {
    const offer = offerFor()
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Để sau')
    await act(async () => offer.hook().askTasks?.())
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toMatch(/Hôm nay còn 3 việc/)
    offer.unmount()
    const none = offerFor('paid', [])
    await act(async () => none.hook().askTasks?.())
    expect(none.spec()?.text).toBe(
      'Hôm nay bạn không còn việc nào để làm cùng Mầm.',
    )
    await pressButton(none.spec(), 'Xong')
    expect(none.spec()).toBeNull()
  })

  it('a free user picking the tasks still sees the Plus teaser', async () => {
    const offer = offerFor('free')
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Để sau')
    await act(async () => offer.hook().askHelp?.())
    await pressButton(offer.spec(), 'Làm các việc còn lại trong kế hoạch')
    expect(buttonsOf(offer.spec())[0]).toMatchObject({ label: 'Xem gói Plus' })
  })
})
