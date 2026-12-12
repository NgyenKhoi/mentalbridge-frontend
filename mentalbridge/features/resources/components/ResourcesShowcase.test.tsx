import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import type { PlanResourceActionsV1 } from '@/features/support-plan/api/support-plan-contract'
import type { PublicResourceSummary } from '../api/browser-resources'
import ResourcesShowcase from './ResourcesShowcase'

vi.mock('./PlanResourcesSection', () => ({
  PlanResourcesSection: ({
    onPlanChange,
  }: {
    onPlanChange?: (plan: PlanResourceActionsV1 | null) => void
  }) => {
    useEffect(() => {
      onPlanChange?.(api.planProjection)
    }, [onPlanChange])
    return <div data-testid="plan-resources-section" />
  },
}))

vi.mock('@/features/emotion-check-in/TodayEmotionSummary', () => ({
  TodayEmotionSummary: () => <div data-testid="today-emotion-summary" />,
}))

const api = vi.hoisted(() => ({
  getResourceCatalogue: vi.fn(),
  getResourceProgress: vi.fn(),
  saveResourceProgress: vi.fn(),
  getResourceJourney: vi.fn(),
  getResourceBookmarks: vi.fn(),
  saveResourceBookmark: vi.fn(),
  deleteResourceBookmark: vi.fn(),
  planProjection: null as PlanResourceActionsV1 | null,
}))

vi.mock('../api/browser-resources', () => ({
  getResourceCatalogue: api.getResourceCatalogue,
}))
vi.mock('../api/browser-resource-progress', () => ({
  getResourceProgress: api.getResourceProgress,
  saveResourceProgress: api.saveResourceProgress,
}))
vi.mock('../api/browser-resource-journey', () => ({
  getResourceJourney: api.getResourceJourney,
  ResourceJourneyBrowserError: class ResourceJourneyBrowserError extends Error {
    constructor(readonly status: number) {
      super('Resource journey request failed')
    }
  },
}))
vi.mock('../api/browser-resource-engagement', () => ({
  getResourceBookmarks: api.getResourceBookmarks,
  saveResourceBookmark: api.saveResourceBookmark,
  deleteResourceBookmark: api.deleteResourceBookmark,
}))

const resource: PublicResourceSummary = {
  id: '00000000-0000-4000-8000-000000000201',
  category: 'BREATHING',
  resourceKind: 'PRACTICE',
  interactionType: 'BREATHING_PACER',
  repeatability: 'REPEATABLE',
  completionMode: 'EXPLICIT',
  streakEligible: true,
  expectedDurationMinutes: 4,
  cooldownDays: 0,
  recommendedFrequencyPerWeek: 5,
  planTags: ['ANXIETY_SYMPTOMS'],
  locale: 'vi-VN',
  title: 'Nhịp thở chậm',
  summary: 'Một bài thực hành dịu dàng để trở về với hiện tại.',
  sourceOrganization: 'MentalBridge Content Review',
  status: 'PUBLISHED',
  reviewedAt: '2026-09-20T00:00:00.000Z',
  createdAt: '2026-09-01T00:00:00.000Z',
}

function journey(date: string, completed = 0, streak = 0) {
  return {
    assignmentId: '00000000-0000-4000-8000-000000000301',
    localDate: date,
    planId: '00000000-0000-4000-8000-000000000302',
    planVersion: 7,
    planDay: 10,
    planStage: 'MAINTENANCE' as const,
    items: [{ position: 1, resource, reason: 'PLAN_SELECTED' as const }],
    progress: {
      dailyCompleted: completed,
      dailyTotal: 1,
      learningCompleted: 0,
      learningTotal: 0,
      practiceStreakDays: streak,
    },
    weekStart: '2026-09-28',
    bingo: [],
  }
}

function planProjection(): PlanResourceActionsV1 {
  return {
    planState: 'ACTIVE',
    localDate: '2026-09-29',
    timeZone: 'Asia/Bangkok',
    actions: [
      {
        actionId: 'plan-action-1',
        actionVersion: 1,
        title: resource.title,
        resource: {
          resourceId: resource.id,
          resourceVersion: '7',
          publicationId: 'publication-1',
        },
        schedule: null,
        today: {
          occurrenceId: 'occurrence-1',
          occurrenceVersion: 0,
          displayState: 'SCHEDULED',
          completionEvidence: null,
        },
      },
    ],
  }
}

describe('ResourcesShowcase owner data', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 29, 9))
    vi.clearAllMocks()
    api.planProjection = planProjection()
    api.getResourceCatalogue.mockResolvedValue({
      items: [resource],
      hasMore: false,
    })
    api.getResourceProgress.mockResolvedValue([])
    api.getResourceJourney.mockImplementation(async (date: string) =>
      journey(date),
    )
    api.getResourceBookmarks.mockResolvedValue([])
    api.saveResourceBookmark.mockResolvedValue({
      resourceId: resource.id,
      contentVersion: '7',
      savedAt: '2026-09-29T02:15:00.000Z',
      version: '0',
    })
  })

  afterEach(() => vi.useRealTimers())

  it('leaves the static habit bingo and the achievements copy to their own pages', async () => {
    render(<ResourcesShowcase />)
    await screen.findByRole('heading', { level: 1, name: resource.title })
    expect(screen.queryByText('Bingo Thói Quen Tâm Trí')).toBeNull()
    expect(screen.queryByText('Bộ sưu tập hành trình')).toBeNull()
  })

  it('shows saved plan activity without invented XP or streaks', async () => {
    render(<ResourcesShowcase />)
    expect(
      await screen.findByRole('heading', { level: 1, name: resource.title }),
    ).toBeVisible()
    expect(await screen.findByText('Chưa có chuỗi thực hành')).toBeVisible()
    expect(
      await screen.findByText('0/1 hoạt động hôm nay đã ghi nhận'),
    ).toBeVisible()
    expect(screen.getByText('MentalBridge Content Review')).toBeVisible()
    expect(document.body).not.toHaveTextContent(/\bXP\b|420\/600|Cấp độ 2/)
  })

  it('keeps today visible when an older day fails to load', async () => {
    api.planProjection!.actions[0].today!.displayState = 'COMPLETED'
    api.getResourceJourney.mockImplementation(async (date: string) => {
      if (date === '2026-09-25') throw new Error('Unavailable')
      return journey(date, date === '2026-09-29' ? 1 : 0, 4)
    })
    render(<ResourcesShowcase />)
    expect(await screen.findByText('4 ngày đã lưu')).toBeVisible()
    expect(
      await screen.findByText('1/1 hoạt động hôm nay đã ghi nhận'),
    ).toBeVisible()
    expect(
      screen.getByText(
        'Một số ngày trước chưa tải được. Tiến độ hôm nay vẫn là dữ liệu đã lưu.',
      ),
    ).toBeVisible()
  })

  it('uses the ACTIVE plan projection for today count independently of journey totals', async () => {
    const projection = planProjection()
    const first = projection.actions[0]
    projection.planState = 'ACTIVE'
    projection.actions = [
      { ...first, today: { ...first.today!, displayState: 'COMPLETED' } },
      { ...first, actionId: 'plan-action-2' },
      { ...first, actionId: 'plan-action-3', today: null },
      {
        ...first,
        actionId: 'plan-action-skipped',
        today: { ...first.today!, displayState: 'SKIPPED' },
      },
    ]
    api.planProjection = projection
    render(<ResourcesShowcase />)
    expect(
      await screen.findByText('1/2 hoạt động hôm nay đã ghi nhận'),
    ).toBeVisible()
    expect(screen.queryByText('0/1 hoạt động đã hoàn thành')).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Hoạt động trong kế hoạch hôm nay' }),
    ).toHaveAttribute('href', '#plan-resources')
  })

  it('says a plan day has no activity instead of 0/0 and points to the plan schedule', async () => {
    const projection = planProjection()
    projection.planState = 'ACTIVE'
    projection.actions = projection.actions.map((action) => ({
      ...action,
      today: null,
    }))
    api.planProjection = projection
    render(<ResourcesShowcase />)
    expect(
      await screen.findByText('Hôm nay không có hoạt động trong kế hoạch'),
    ).toBeVisible()
    expect(screen.queryByText(/0\/0/)).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Xem lịch hoạt động trong kế hoạch' }),
    ).toHaveAttribute('href', '#plan-resources')
  })

  it('neither counts today nor asks for the journey while the plan is paused', async () => {
    api.planProjection!.planState = 'PAUSED'
    render(<ResourcesShowcase />)
    expect(
      await screen.findByRole('link', {
        name: 'Hoạt động trong kế hoạch hôm nay',
      }),
    ).toHaveAttribute('href', '#plan-resources')
    expect(screen.queryByTestId('today-plan-progress')).toBeNull()
    expect(screen.queryByLabelText('Bảy ngày gần đây')).toBeNull()
    expect(api.getResourceJourney).not.toHaveBeenCalled()
  })

  it('hides the side plan count and week strip when the plan is unavailable', async () => {
    api.planProjection = null
    render(<ResourcesShowcase />)
    await screen.findByRole('heading', { level: 1, name: resource.title })
    expect(screen.queryByTestId('today-plan-progress')).toBeNull()
    expect(screen.queryByLabelText('Bảy ngày gần đây')).toBeNull()
    expect(
      screen.queryByRole('link', { name: 'Hoạt động trong kế hoạch hôm nay' }),
    ).toBeNull()
  })

  it('retries the recent-activity history and the bookmarks after a failed load', async () => {
    api.getResourceProgress.mockRejectedValueOnce(new Error('Unavailable'))
    api.getResourceBookmarks.mockRejectedValueOnce(new Error('Unavailable'))
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<ResourcesShowcase />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Chưa tải được lịch sử hoạt động.')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByText(/Chưa có hoạt động hoàn thành nào/),
    ).toBeVisible()
    expect(api.getResourceProgress).toHaveBeenCalledTimes(2)
    await user.click(
      screen.getByRole('button', { name: 'Chưa tải được mục đã lưu. Thử lại' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Lưu hoạt động nổi bật' }),
    ).toBeVisible()
    expect(api.getResourceBookmarks).toHaveBeenCalledTimes(2)
  })

  it('persists bookmarks through the owner API', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<ResourcesShowcase />)
    await user.click(
      await screen.findByRole('button', { name: 'Lưu hoạt động nổi bật' }),
    )
    expect(api.saveResourceBookmark).toHaveBeenCalledWith(resource.id)
    expect(
      await screen.findByRole('button', { name: 'Bỏ lưu hoạt động nổi bật' }),
    ).toBeVisible()
  })
})
