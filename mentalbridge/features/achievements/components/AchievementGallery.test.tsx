import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AchievementCollection } from '../api/browser-achievements'
import AchievementGallery from './AchievementGallery'

const api = vi.hoisted(() => ({
  getAchievements: vi.fn(),
}))

vi.mock('../api/browser-achievements', () => api)

function collection(
  visibilityState: 'VISIBLE' | 'HIDDEN' = 'VISIBLE',
): AchievementCollection {
  const definition = (
    definitionId: string,
    domain: 'JOURNAL' | 'EMOTION_CHECK_IN' | 'RESOURCE',
    status: 'EARNED' | 'UNEARNED' | 'SOURCE_UNAVAILABLE',
  ) => ({
    definitionId,
    domain,
    kind: definitionId.includes('first')
      ? ('MILESTONE' as const)
      : ('CONSISTENCY' as const),
    tier: definitionId.includes('first')
      ? ('FIRST_STEP' as const)
      : ('STEADY_STEP' as const),
    title: definitionId,
    description: 'Mô tả dữ liệu đã lưu.',
    status,
    evidenceClass: 'OWNER_SOURCE_FACT' as const,
    unlockedAt: status === 'EARNED' ? '2026-10-12T05:00:00.000Z' : null,
    ruleVersion: 'achievement-rules-v1' as const,
    privacy: 'PRIVATE' as const,
    progress:
      status === 'SOURCE_UNAVAILABLE'
        ? null
        : {
            current: status === 'EARNED' ? 1 : 0,
            target: 1,
            unit: 'EVENT' as const,
          },
  })
  return {
    visibilityState,
    preferenceVersion: visibilityState === 'VISIBLE' ? '0' : '1',
    policyVersion: 'achievement-rules-v1',
    calculatedAt: '2026-10-13T05:00:00.000Z',
    sources: [
      {
        domain: 'JOURNAL',
        availability: 'AVAILABLE',
        asOfLocalDate: '2026-10-13',
      },
      {
        domain: 'EMOTION_CHECK_IN',
        availability: 'UNAVAILABLE',
        asOfLocalDate: null,
      },
      { domain: 'RESOURCE', availability: 'AVAILABLE', asOfLocalDate: null },
      { domain: 'JOURNEY', availability: 'DEFERRED', asOfLocalDate: null },
    ],
    items: [
      definition('journal.first-entry', 'JOURNAL', 'EARNED'),
      definition('journal.streak-3-days', 'JOURNAL', 'EARNED'),
      definition('journal.streak-7-days', 'JOURNAL', 'UNEARNED'),
      definition(
        'emotion.first-check-in',
        'EMOTION_CHECK_IN',
        'SOURCE_UNAVAILABLE',
      ),
      definition(
        'emotion.streak-3-days',
        'EMOTION_CHECK_IN',
        'SOURCE_UNAVAILABLE',
      ),
      definition(
        'emotion.streak-7-days',
        'EMOTION_CHECK_IN',
        'SOURCE_UNAVAILABLE',
      ),
      definition('resource.first-completion', 'RESOURCE', 'EARNED'),
      definition('resource.variety-3', 'RESOURCE', 'UNEARNED'),
      definition('resource.practice-3-days', 'RESOURCE', 'EARNED'),
      definition('resource.practice-7-days', 'RESOURCE', 'UNEARNED'),
      {
        definitionId: 'journey.new-chapter',
        domain: 'JOURNEY',
        kind: 'JOURNEY',
        tier: 'JOURNEY',
        title: 'Một chương mới',
        description: 'Chỉ mở sau xác nhận chủ động.',
        status: 'DEFERRED',
        evidenceClass: 'USER_CONFIRMED_JOURNEY',
        unlockedAt: null,
        ruleVersion: 'achievement-rules-v1',
        privacy: 'PRIVATE',
        progress: null,
      },
    ],
  }
}

describe('AchievementGallery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAchievements.mockResolvedValue({
      collection: collection(),
      etag: '"0"',
    })
  })

  it('renders factual earned, unavailable, and deferred states without clinical claims', async () => {
    render(<AchievementGallery />)
    expect(
      await screen.findByRole('heading', { name: 'Dấu mốc của bạn' }),
    ).toBeVisible()
    expect(screen.getByLabelText('4 dấu mốc đã ghi nhận')).toBeVisible()
    const emotion = screen
      .getByRole('heading', { name: 'Check-in cảm xúc' })
      .closest('section')
    expect(emotion).not.toBeNull()
    expect(within(emotion!).getAllByText('Chưa thể xác minh')).toHaveLength(3)
    expect(
      screen.getByRole('heading', { name: 'Một chương mới' }),
    ).toBeVisible()
    expect(screen.getByText('Chưa mở trong phiên bản này')).toBeVisible()
    expect(
      screen.getByText(/Không có chuỗi nào bị mất; quay lại lúc nào cũng được/),
    ).toBeVisible()
    expect(
      screen
        .getAllByRole('tab')
        .map((tab) => tab.textContent?.replace(/\d+$/, '')),
    ).toEqual(['Tất cả', 'Đã có', 'Sắp mở'])
    expect(
      screen.queryByText(/Đã đạt|Chưa đạt|còn \d+ ngày|đừng bỏ lỡ|mất chuỗi/i),
    ).not.toBeInTheDocument()
    expect(screen.getByText(/PHQ-9\/GAD-7/)).toBeVisible()
    expect(
      screen.queryByText(/điểm điều trị|đã hồi phục|hạng nhất/i),
    ).not.toBeInTheDocument()
  })

  it('retries unavailable sources and never renders stale source progress', async () => {
    const user = userEvent.setup()
    render(<AchievementGallery />)
    const retry = await screen.findByRole('button', { name: 'Thử lại kết nối' })
    expect(screen.queryByText(/0\/1.*cảm xúc/i)).not.toBeInTheDocument()
    await user.click(retry)
    expect(api.getAchievements).toHaveBeenCalledTimes(2)
  })

  it.each(['VISIBLE', 'HIDDEN'] as const)(
    'shows the owner collection without visibility controls when the saved preference is %s',
    async (visibilityState) => {
      api.getAchievements.mockResolvedValue({
        collection: collection(visibilityState),
        etag: visibilityState === 'HIDDEN' ? '"1"' : '"0"',
      })
      render(<AchievementGallery />)
      expect(
        await screen.findByRole('heading', { name: 'journal.first-entry' }),
      ).toBeVisible()
      expect(screen.getByText('Riêng tư cho bạn')).toBeVisible()
      expect(screen.queryByRole('switch')).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /(?:Ẩn|Hiện) bộ sưu tập/i }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText('Bộ sưu tập đang được ẩn'),
      ).not.toBeInTheDocument()
      expect(api.getAchievements).toHaveBeenCalledTimes(1)
    },
  )

  it('retries a failed collection read', async () => {
    const user = userEvent.setup()
    api.getAchievements.mockRejectedValueOnce(new Error('unavailable'))
    render(<AchievementGallery />)
    expect(
      await screen.findByRole('heading', { name: 'Chưa thể mở bộ sưu tập' }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('heading', { name: 'journal.first-entry' }),
    ).toBeVisible()
  })

  it('renders interactive blooming garden landscape strip with flowers for milestones', async () => {
    render(<AchievementGallery />)
    expect(await screen.findByText('Dải Đất Đang Nở Hoa')).toBeVisible()
    expect(screen.getByText('Sinh thái đang phát triển')).toBeVisible()
    expect(screen.getByText('Mức độ đâm chồi: Cấp 2')).toBeVisible()
  })

  it('filters milestones by tab and updates filter summary', async () => {
    const user = userEvent.setup()
    render(<AchievementGallery />)
    await screen.findByRole('heading', { name: 'Dấu mốc của bạn' })

    const earnedTab = screen.getByRole('tab', { name: /đã có/i })
    await user.click(earnedTab)
    expect(screen.getByText('Hiển thị 4/11 dấu mốc')).toBeVisible()

    const unearnedTab = screen.getByRole('tab', { name: /sắp mở/i })
    await user.click(unearnedTab)
    expect(screen.getByText('Hiển thị 3/11 dấu mốc')).toBeVisible()
  })

  it('opens and closes celebration modal when triggered', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    render(<AchievementGallery />)
    await screen.findByRole('heading', { name: 'Dấu mốc của bạn' })

    const celebrateBtn = screen.getByRole('button', {
      name: /xem đóa hoa vừa nở/i,
    })
    await user.click(celebrateBtn)

    expect(
      await screen.findByRole('heading', {
        name: 'Một bông hoa vừa nở trong khu vườn của bạn',
      }),
    ).toBeVisible()

    const acceptBtn = screen.getByRole('button', {
      name: /cảm ơn, mình đã nhận lấy/i,
    })
    await user.click(acceptBtn)

    expect(
      screen.queryByRole('heading', {
        name: 'Một bông hoa vừa nở trong khu vườn của bạn',
      }),
    ).not.toBeInTheDocument()
  })

  it('skips every remaining new milestone at once', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    render(<AchievementGallery />)
    await screen.findByRole('heading', { name: 'Dấu mốc của bạn' })

    await user.click(
      screen.getByRole('button', { name: /xem đóa hoa vừa nở/i }),
    )
    await user.click(await screen.findByRole('button', { name: /^Bỏ qua/ }))

    expect(
      screen.queryByRole('heading', {
        name: 'Một bông hoa vừa nở trong khu vườn của bạn',
      }),
    ).not.toBeInTheDocument()
    expect(
      JSON.parse(
        localStorage.getItem('mentalbridge_seen_achievements') ?? '[]',
      ),
    ).toHaveLength(4)
  })
})
