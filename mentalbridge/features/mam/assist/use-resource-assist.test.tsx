import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PublicResourceSummary } from '@/features/resources/api/browser-resources'
import type { Emotion } from '@/lib/emotion-check-in/contract'
import {
  emotionOccurrenceFixture,
  nativeSupportPlanFixture,
} from '@/features/support-plan/testing/native-support-plan-fixture'
import { localDateIn } from '@/features/support-plan/workspace/workspace-model'
import { useMamSuppress } from '../mam-suppression'
import { rankResources } from './assist-resource'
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
import { useResourceAssist } from './use-resource-assist'

const mocks = vi.hoisted(() => ({
  credits: vi.fn(),
  checkIn: vi.fn(),
  catalogue: vi.fn(),
  currentPlan: vi.fn(),
  occurrences: vi.fn(),
}))
vi.mock('../MamDockSlot', async (original) => ({
  ...(await original<typeof import('../MamDockSlot')>()),
  useMamAccountId: () => 'acct-1',
}))
vi.mock('@/features/service-credits/api/browser-client', () => ({
  browserServiceCredits: { get: mocks.credits },
}))
vi.mock('@/features/emotion-check-in/api/browser-emotion-check-in', () => ({
  getEmotionCheckIn: mocks.checkIn,
}))
vi.mock('@/features/resources/api/browser-resources', () => ({
  getResourceCatalogue: mocks.catalogue,
}))
vi.mock('@/features/support-plan/api/browser-support-plan-actions', () => ({
  getCurrentSupportPlanActions: mocks.currentPlan,
  getSupportPlanActionOccurrences: mocks.occurrences,
}))

const resource = (
  id: string,
  category: PublicResourceSummary['category'],
  minutes: number,
  over: Partial<PublicResourceSummary> = {},
) =>
  ({
    id,
    category,
    title: `Bài ${id}`,
    status: 'PUBLISHED',
    expectedDurationMinutes: minutes,
    ...over,
  }) as PublicResourceSummary

const items = [
  resource('thở-3', 'BREATHING', 3),
  resource('thở-5', 'BREATHING', 5),
  resource('thiền-5', 'MEDITATION', 5),
  resource('viết-10', 'JOURNALING', 10),
  resource('đọc-6', 'ARTICLE', 6),
  resource('nháp-4', 'BREATHING', 4, { status: 'DRAFT' as never }),
]

beforeEach(() => {
  window.history.replaceState(null, '', '/resources')
  mocks.credits.mockResolvedValue(PLUS)
  mocks.checkIn.mockResolvedValue({ emotion: 'LOW' satisfies Emotion })
  mocks.catalogue.mockResolvedValue({ items })
  mocks.currentPlan.mockRejectedValue(api('SUPPORT_PLAN_NOT_FOUND', 404))
})
afterEach(() => {
  window.history.replaceState(null, '', '/')
  resetAssist()
  vi.clearAllMocks()
})

describe('rankResources', () => {
  it('prefers the matching categories, the longest that still fits first, and skips drafts', () => {
    const ids = rankResources(items, 'VERY_LOW', 5).map((p) => p.resource.id)
    expect(ids).toEqual(['thở-5', 'thở-3', 'thiền-5'])
  })

  it('maps neutral to reflection and good to writing or reading', () => {
    expect(rankResources(items, 'OKAY', 10)[0].resource.id).toBe('viết-10')
    expect(rankResources(items, 'GREAT', 10)[0].resource.id).toBe('viết-10')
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
    mocks.currentPlan.mockResolvedValue(nativeSupportPlanFixture())
    mocks.occurrences.mockResolvedValue({
      occurrences: [
        {
          ...emotionOccurrenceFixture(),
          localDate: localDateIn('Asia/Ho_Chi_Minh'),
          state: 'COMPLETED',
        },
      ],
    })
  }

  it('asks before offering more after a finished day, then shows duration choices', async () => {
    completedPlan()
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toContain('Muốn xem thêm bài mới không?')
    expect(mocks.catalogue).not.toHaveBeenCalled()
    await pressButton(offer.spec(), 'Xem thêm bài mới')
    await waitForKind(offer.spec, 'choices')
  })

  it('closes the finished-day offer when more is declined', async () => {
    completedPlan()
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    await pressButton(offer.spec(), 'Không, để sau')
    expect(offer.spec()).toBeNull()
    expect(mocks.catalogue).not.toHaveBeenCalled()
  })

  it('stays silent when opening a specific plan resource', async () => {
    window.history.replaceState(
      null,
      '',
      '/resources?planAction=activity#plan-resources',
    )
    const offer = mountOffer(useResourceAssist)
    await act(async () => {})
    expect(offer.spec()).toBeNull()
    expect(mocks.checkIn).not.toHaveBeenCalled()
    expect(mocks.currentPlan).not.toHaveBeenCalled()
  })

  it('offers 3, 5 or 10 minutes to a paid user with a check-in today, and only opens a resource', async () => {
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    expect(offer.spec()?.text).toBe('Mầm chọn giúp 1 bài hợp với hôm nay nhé?')
    const body = offer.spec()?.body
    if (body?.kind !== 'choices') throw new Error('choices expected')
    expect(body.chips.map((chip) => chip.label)).toEqual([
      '3 phút',
      '5 phút',
      '10 phút',
    ])
    await pressChip(offer.spec(), '5 phút')
    await waitForKind(offer.spec, 'note')
    const pick = offer.spec()?.body
    if (pick?.kind !== 'note') throw new Error('note expected')
    expect(pick.title).toBe('Bài thở-5 · 5 phút')
    expect(pick.detail).toBe('Bài ngắn, hợp để thả lỏng.')
    const open = buttonsOf(offer.spec())[0]
    expect(open.label).toBe('Mở bài này')
    expect(open.href).toMatch(
      /^\/resources\/.+\?from=resources&date=\d{4}-\d{2}-\d{2}$/,
    )
    expect(open.onClick).toBeUndefined()
  })

  it('has no "Bài khác" when only one resource fits', async () => {
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '3 phút')
    await waitForKind(offer.spec, 'note')
    // Only one resource fits 3 minutes: no "Bài khác".
    expect(buttonsOf(offer.spec()).map((b) => b.label)).toEqual([
      'Mở bài này',
      'Để sau',
    ])
  })

  it('cycles through the candidates with "Bài khác"', async () => {
    const offer = mountOffer(useResourceAssist)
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
    mocks.catalogue.mockResolvedValue({
      items: [resource('dài', 'ARTICLE', 20)],
    })
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '3 phút')
    await act(async () => {})
    expect(offer.spec()?.text).toBe(
      'Chưa có bài nào trong 3 phút. Mình thử thời gian khác nhé?',
    )
    expect(offer.spec()?.body.kind).toBe('choices')
  })

  it('a failed catalogue read says so and retries', async () => {
    mocks.catalogue.mockRejectedValueOnce(api('X', 500))
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'choices')
    await pressChip(offer.spec(), '5 phút')
    await waitForKind(offer.spec, 'note')
    expect(offer.spec()?.text).toBe('Chưa tải được thư viện. Bạn thử lại nhé.')
    await pressButton(offer.spec(), 'Thử lại')
    await act(async () => {})
    expect(offer.spec()?.body).toMatchObject({ kind: 'note', tone: 'plain' })
  })

  it('offers nothing without a check-in today (and never reads its factors or note)', async () => {
    mocks.checkIn.mockRejectedValue(api('NOT_FOUND', 404))
    const offer = mountOffer(useResourceAssist)
    await act(async () => {})
    expect(offer.spec()).toBeNull()
  })

  it('shows a free user a one-line teaser', async () => {
    mocks.credits.mockResolvedValue(FREE)
    const offer = mountOffer(useResourceAssist)
    await waitForKind(offer.spec, 'note')
    expect(buttonsOf(offer.spec())[0]).toMatchObject({
      label: 'Xem gói Plus',
      href: '/subscription',
    })
    expect(mocks.checkIn).not.toHaveBeenCalled()
  })

  it('stays quiet under a suppression, and "Để sau" silences it for the day', async () => {
    const hide = renderHook(() => useMamSuppress(true, 'hide'))
    const quiet = mountOffer(useResourceAssist)
    await act(async () => {})
    expect(quiet.spec()).toBeNull()
    hide.unmount()
    await waitForKind(quiet.spec, 'choices')
    await pressButton(quiet.spec(), 'Để sau')
    quiet.unmount()
    const again = mountOffer(useResourceAssist)
    await act(async () => {})
    expect(again.spec()).toBeNull()
  })
})
