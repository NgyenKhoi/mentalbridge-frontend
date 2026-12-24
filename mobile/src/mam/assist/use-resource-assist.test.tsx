// Ported from mentalbridge/features/mam/assist/use-resource-assist.test.tsx; keep in sync.
import { act, renderHook } from '@testing-library/react-native'

import type { EmotionCheckIn } from '@/emotion/emotion-contract'
import type { ResourceSummary } from '@/resources/resource-contract'
import {
  nativeOccurrence,
  nativePlan,
} from '@/support-plan/native-plan-test-fixtures'

import { localToday } from '../core/companion-copy'
import { useMamSuppress } from '../core/mam-suppression'
import { rankResources } from './assist-resource'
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
} from './assist-test-kit'
import { localDateIn } from './plan-rows'
import { useResourceAssist } from './use-resource-assist'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))
jest.mock('./assist-api', () => ({
  useAssistApi: () => jest.requireActual('./assist-test-kit').assistApi.current,
}))

const api = () => assistApi.current

const resource = (
  id: string,
  category: ResourceSummary['category'],
  minutes: number,
  over: Partial<ResourceSummary> = {},
) =>
  ({
    id,
    category,
    title: `Bài ${id}`,
    status: 'PUBLISHED',
    expectedDurationMinutes: minutes,
    ...over,
  }) as ResourceSummary

const items = [
  resource('thở-3', 'BREATHING', 3),
  resource('thở-5', 'BREATHING', 5),
  resource('thiền-5', 'MEDITATION', 5),
  resource('viết-10', 'JOURNALING', 10),
  resource('đọc-6', 'ARTICLE', 6),
  resource('nháp-4', 'BREATHING', 4, { status: 'DRAFT' as never }),
]

beforeEach(() => {
  resetAssist()
  api().credits.mockResolvedValue(PLUS)
  api().emotion.mockResolvedValue('LOW' satisfies EmotionCheckIn['emotion'])
  api().resources.mockResolvedValue(items)
  api().currentPlan.mockRejectedValue(apiError('SUPPORT_PLAN_NOT_FOUND', 404))
})
afterEach(() => jest.clearAllMocks())

describe('rankResources', () => {
  it('prefers the matching categories, the longest that still fits first, and skips drafts', () => {
    const ids = rankResources(items, 'VERY_LOW', 5).map((p) => p.resource.id)
    expect(ids).toEqual(['thở-5', 'thở-3', 'thiền-5'])
  })

  it('maps neutral to reflection and good to writing or reading', () => {
    expect(rankResources(items, 'OKAY', 10)[0]?.resource.id).toBe('viết-10')
    expect(rankResources(items, 'GREAT', 10)[0]?.resource.id).toBe('viết-10')
    expect(rankResources(items, 'GOOD', 6).map((p) => p.resource.id)[0]).toBe(
      'đọc-6',
    )
  })

  it('falls back to any resource within budget, and to nothing when none fits', () => {
    const fallback = rankResources([resource('đọc-6', 'ARTICLE', 6)], 'LOW', 10)
    expect(fallback).toEqual([
      {
        resource: expect.objectContaining({ id: 'đọc-6' }),
        reason: 'Vừa với 10 phút của bạn.',
      },
    ])
    expect(rankResources(items, 'LOW', 2)).toEqual([])
  })

  it('never names the emotion in a reason', () => {
    for (const emotion of ['VERY_LOW', 'LOW', 'OKAY', 'GOOD', 'GREAT'] as const)
      for (const pick of rankResources(items, emotion, 10))
        expect(pick.reason).not.toMatch(/buồn|tệ|không tốt|cảm xúc|tâm trạng/i)
  })
})

describe('useResourceAssist', () => {
  function completedPlan() {
    api().currentPlan.mockResolvedValue(nativePlan())
    api().occurrences.mockResolvedValue({
      occurrences: [
        nativeOccurrence({
          localDate: localDateIn('Asia/Ho_Chi_Minh'),
          state: 'COMPLETED',
        }),
      ],
    } as never)
  }

  it('asks before offering more after a finished day, then shows duration choices', async () => {
    completedPlan()
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toContain('Muốn xem thêm bài mới không?')
    expect(api().resources).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Xem thêm bài mới')
    await waitForKind(offer.spec, 'choices')
  })

  it('closes the finished-day offer when more is declined', async () => {
    completedPlan()
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Không, để sau')
    expect(offer.spec()).toBeNull()
    expect(api().resources).not.toHaveBeenCalled()
  })

  it('offers as before when the plan cannot be read', async () => {
    api().currentPlan.mockRejectedValue(new Error('offline'))
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
  })

  it('offers 3, 5 or 10 minutes to a paid user with a check-in today, and only opens a resource', async () => {
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Mầm chọn giúp 1 bài hợp với hôm nay nhé?')
    const body = offer.spec()?.body
    if (body?.kind !== 'choices') throw new Error('choices expected')
    expect(body.chips.map((chip) => chip.label)).toEqual([
      '3 phút',
      '5 phút',
      '10 phút',
    ])
    expect(api().emotion).toHaveBeenCalledWith(localToday())
    await pressChip(offer.spec(), '5 phút')
    await waitForKind(offer.spec, 'note')
    const pick = offer.spec()?.body
    if (pick?.kind !== 'note') throw new Error('note expected')
    expect(pick.title).toBe('Bài thở-5 · 5 phút')
    expect(pick.detail).toBe('Bài ngắn, hợp để thả lỏng.')
    const open = buttonsOf(offer.spec())[0]
    expect(open?.label).toBe('Mở bài này')
    expect(open?.href).toMatch(
      /^\/resources\/.+\?from=resources&date=\d{4}-\d{2}-\d{2}$/,
    )
    expect(open?.onClick).toBeUndefined()
  })

  it('has no "Bài khác" when only one resource fits', async () => {
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '3 phút')
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec()).map((b) => b.label)).toEqual([
      'Mở bài này',
      'Để sau',
    ])
  })

  it('cycles through the candidates with "Bài khác"', async () => {
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '5 phút')
    await waitForKind(offer.spec, 'note')
    const titleOf = () => {
      const body = offer.spec()?.body
      return body?.kind === 'note' ? body.title : ''
    }
    expect(titleOf()).toBe('Bài thở-5 · 5 phút')
    await pressButton(offer.spec(), 'Bài khác')
    expect(titleOf()).toBe('Bài thở-3 · 3 phút')
  })

  it('says so when nothing fits the minutes and asks again', async () => {
    api().resources.mockResolvedValue([resource('dài', 'ARTICLE', 20)])
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '3 phút')
    await act(async () => {})
    expect(offer.spec()?.text).toBe(
      'Chưa có bài nào trong 3 phút. Mình thử thời gian khác nhé?',
    )
    expect(offer.spec()?.body.kind).toBe('choices')
  })

  it('a failed catalogue read says so and retries', async () => {
    api().resources.mockRejectedValueOnce(apiError('X', 500))
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '5 phút')
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toBe('Chưa tải được thư viện. Bạn thử lại nhé.')
    await pressButton(offer.spec(), 'Thử lại')
    await act(async () => {})
    expect(offer.spec()?.body).toMatchObject({ kind: 'note', tone: 'plain' })
  })

  it('offers nothing without a check-in today (and never reads its factors or note)', async () => {
    api().emotion.mockRejectedValue(apiError('NOT_FOUND', 404))
    const offer = await mountOffer(useResourceAssist)
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('shows a free user a one-line teaser', async () => {
    api().credits.mockResolvedValue(FREE)
    const offer = await mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
    expect(api().emotion).not.toHaveBeenCalled()
  })

  it('stays quiet under a suppression, and "Để sau" silences it for the day', async () => {
    const hide = await renderHook(() => useMamSuppress(true, 'hide'))
    const quiet = await mountOffer(useResourceAssist)
    await act(async () => {})
    expect(quiet.spec()).toBeNull()
    await hide.unmount()
    await waitForKind(quiet.spec, 'choices')
    await pressButton(quiet.spec(), 'Để sau')
    expect(silenceOf('resources')).not.toBeNull()
    await quiet.unmount()
    const again = await mountOffer(useResourceAssist)
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })
})
