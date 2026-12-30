import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACHIEVEMENT_RECHECK_EVENT,
  seenAchievementsKey,
} from '../achievement-celebration'
import { AccountScope } from '@/features/auth/components/AccountScope'
import { gardenFixture } from '../testing/garden-fixture'
import AchievementGallery from './AchievementGallery'

const api = vi.hoisted(() => ({ getAchievements: vi.fn() }))
const nav = vi.hoisted(() => ({ query: '', replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(nav.query),
  useRouter: () => ({ replace: nav.replace }),
}))
vi.mock('../api/browser-achievements', () => api)
vi.mock('next/dynamic', () => ({
  default: () =>
    function GardenScene() {
      return <div role="img" aria-label="Khu vườn 3D tương tác" />
    },
}))

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AccountScope accountId="user-1">{children}</AccountScope>
)

function sample() {
  const collection = gardenFixture(false)
  for (const index of [0, 1, 6, 8])
    collection.items[index] = {
      ...collection.items[index],
      status: 'EARNED',
      unlockedAt: '2026-11-12T05:00:00Z',
    }
  for (const index of [3, 4, 5])
    collection.items[index] = {
      ...collection.items[index],
      status: 'SOURCE_UNAVAILABLE',
      progress: null,
    }
  collection.sources[1].availability = 'UNAVAILABLE'
  return collection
}

describe('AchievementGallery', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    window.history.replaceState({}, '', '/')
    nav.query = ''
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    api.getAchievements.mockResolvedValue({ collection: sample(), etag: '"0"' })
  })

  it('renders factual earned, unavailable and deferred states without clinical claims', async () => {
    render(<AchievementGallery />, { wrapper })
    await screen.findByRole('heading', { name: 'Dấu mốc của bạn' })
    await screen.findByRole('heading', { name: 'Trang viết đầu tiên' })
    expect(screen.getByLabelText('4 dấu mốc đã ghi nhận')).toBeVisible()
    expect(screen.getAllByText('Chưa thể xác minh')).toHaveLength(3)
    expect(screen.getByText('Chưa mở trong phiên bản này')).toBeVisible()
    expect(
      screen.getByText(/Không có chuỗi nào bị mất; quay lại lúc nào cũng được/),
    ).toBeVisible()
    expect(screen.getByText(/PHQ-9\/GAD-7/)).toBeVisible()
    expect(
      screen.queryByText(/đã hồi phục|hạng nhất|điểm điều trị/i),
    ).not.toBeInTheDocument()
  })

  it('retries unavailable sources without showing stale progress', async () => {
    const user = userEvent.setup()
    render(<AchievementGallery />, { wrapper })
    const title = await screen.findByRole('heading', {
      name: 'Lắng nghe cảm xúc đầu tiên',
    })
    const card = title.closest('article')!
    expect(within(card).queryByText(/\d+\/\d+/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thử lại kết nối' }))
    expect(api.getAchievements).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole('heading', { name: 'Trang viết đầu tiên' }),
    ).toBeVisible()
  })

  it.each(['VISIBLE', 'HIDDEN'] as const)(
    'keeps the saved %s collection visible without adding privacy controls',
    async (visibilityState) => {
      api.getAchievements.mockResolvedValue({
        collection: { ...sample(), visibilityState },
        etag: '"0"',
      })
      render(<AchievementGallery />, { wrapper })
      await screen.findByRole('heading', { name: 'Trang viết đầu tiên' })
      expect(screen.queryByRole('switch')).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /(?:Ẩn|Hiện) bộ sưu tập/i }),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    },
  )

  it('recovers after a failed collection read', async () => {
    api.getAchievements.mockRejectedValueOnce(new Error('unavailable'))
    const user = userEvent.setup()
    render(<AchievementGallery />, { wrapper })
    await screen.findByRole('heading', { name: 'Chưa thể mở bộ sưu tập' })
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('heading', { name: 'Trang viết đầu tiên' }),
    ).toBeVisible()
  })

  it('mounts the garden and counts only objects actually unlocked', async () => {
    render(<AchievementGallery />, { wrapper })
    expect(
      await screen.findByRole('img', { name: 'Khu vườn 3D tương tác' }),
    ).toBeVisible()
    expect(screen.getByText('4 hoa đã nở')).toBeVisible()
    expect(screen.getByText('3 cá')).toBeVisible()
    expect(screen.getByText('3 thú, chim & côn trùng')).toBeVisible()
  })

  it('filters by factual state and supports arrow-key tab navigation', async () => {
    const user = userEvent.setup()
    render(<AchievementGallery />, { wrapper })
    const earned = await screen.findByRole('tab', { name: /Đã có/ })
    await user.click(earned)
    expect(screen.getByText('Hiển thị 4/21 dấu mốc')).toBeVisible()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: /Sắp mở/ })).toHaveFocus()
    expect(screen.getByText('Hiển thị 13/21 dấu mốc')).toBeVisible()
    expect(screen.queryByText('Chưa thể xác minh')).not.toBeInTheDocument()
  })

  it.each([false, true])(
    'replays an earned flower without writing source state (reduced motion: %s)',
    async (reducedMotion) => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: reducedMotion })),
      )
      const user = userEvent.setup()
      render(<AchievementGallery />, { wrapper })
      const replay = await screen.findByRole('button', {
        name: 'Phát lại nảy mầm: Trang viết đầu tiên',
      })
      await user.click(replay)
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
      })
      const story = screen.getByRole('region', { name: 'Chi tiết dấu mốc' })
      expect(
        within(story).getByRole('heading', { name: 'Trang viết đầu tiên' }),
      ).toBeVisible()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(api.getAchievements).toHaveBeenCalledTimes(1)
      expect(
        screen.queryByRole('button', { name: /Tưới|Ươm tất cả|Khôi phục/ }),
      ).not.toBeInTheDocument()
    },
  )

  it('baselines old achievements on the first read, then celebrates a later new owner fact', async () => {
    render(<AchievementGallery />, { wrapper })
    await screen.findByRole('heading', { name: 'Trang viết đầu tiên' })
    expect(
      JSON.parse(localStorage.getItem(seenAchievementsKey('user-1'))!),
    ).toHaveLength(4)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const next = sample()
    next.items[2] = {
      ...next.items[2],
      status: 'EARNED',
      unlockedAt: '2026-12-05T05:00:00Z',
    }
    api.getAchievements.mockResolvedValue({ collection: next, etag: '"0"' })
    act(() => window.dispatchEvent(new Event(ACHIEVEMENT_RECHECK_EVENT)))
    expect(
      await screen.findByRole('dialog', undefined, { timeout: 3000 }),
    ).toBeVisible()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Cảm ơn, mình đã nhận lấy' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(
      JSON.parse(localStorage.getItem(seenAchievementsKey('user-1'))!),
    ).toHaveLength(5)
  })

  it('accepts the whole celebration queue at once', async () => {
    vi.useFakeTimers()
    localStorage.setItem(seenAchievementsKey('user-1'), '[]')
    render(<AchievementGallery />, { wrapper })
    await act(async () => {
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Nhận tất cả (còn 4)' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      JSON.parse(localStorage.getItem(seenAchievementsKey('user-1'))!),
    ).toHaveLength(4)
    vi.useRealTimers()
  })

  it('does not celebrate a hidden collection even if its facts are new', async () => {
    localStorage.setItem(seenAchievementsKey('user-1'), '[]')
    api.getAchievements.mockResolvedValue({
      collection: { ...sample(), visibilityState: 'HIDDEN' },
      etag: '"1"',
    })
    render(<AchievementGallery />, { wrapper })
    await screen.findByRole('heading', { name: 'Trang viết đầu tiên' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      JSON.parse(localStorage.getItem(seenAchievementsKey('user-1'))!),
    ).toEqual([])
  })

  it('honors a shell highlight deep link', async () => {
    nav.query = 'highlight=resource.variety-3'
    render(<AchievementGallery />, { wrapper })
    const story = await screen.findByRole('region', {
      name: 'Chi tiết dấu mốc',
    })
    expect(
      within(story).getByRole('heading', {
        name: 'Khám phá ba tài nguyên khác nhau',
      }),
    ).toBeVisible()
    expect(
      within(story).getByRole('link', { name: 'Tới tài nguyên' }),
    ).toHaveAttribute('href', '/resources')
  })

  it('focuses and marks the highlighted flower, scrolled into view', async () => {
    nav.query = 'highlight=resource.variety-3'
    render(<AchievementGallery />, { wrapper })
    const card = await waitFor(() => {
      const element = document.getElementById(
        'achievement-card-resource.variety-3',
      )
      expect(element).toHaveAttribute('data-highlighted', 'true')
      return element!
    })
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth', block: 'center' }),
    )
    // Focus goes to the visible garden region, not the offscreen card button.
    await waitFor(() =>
      expect(
        screen.getByRole('region', {
          name: /đang chỉ vào Khám phá ba tài nguyên khác nhau/,
        }),
      ).toHaveFocus(),
    )
    // The param is dropped so the same link works again later.
    expect(nav.replace).toHaveBeenCalledWith('/achievements', { scroll: false })
    // Choosing another flower clears the emphasis.
    const user = userEvent.setup()
    await user.click(
      screen.getAllByRole('button', { name: /^Xem trong vườn: / })[0],
    )
    expect(card).toHaveAttribute('data-highlighted', 'false')
  })

  it('handles the same highlight link again after the param was dropped', async () => {
    nav.query = 'highlight=resource.variety-3'
    const { rerender } = render(<AchievementGallery />, { wrapper })
    const id = 'achievement-card-resource.variety-3'
    await waitFor(() =>
      expect(document.getElementById(id)).toHaveAttribute(
        'data-highlighted',
        'true',
      ),
    )
    const user = userEvent.setup()
    await user.click(
      screen.getAllByRole('button', { name: /^Xem trong vườn: / })[0],
    )
    expect(document.getElementById(id)).toHaveAttribute(
      'data-highlighted',
      'false',
    )
    nav.query = ''
    rerender(<AchievementGallery />)
    nav.query = 'highlight=resource.variety-3'
    rerender(<AchievementGallery />)
    await waitFor(() =>
      expect(document.getElementById(id)).toHaveAttribute(
        'data-highlighted',
        'true',
      ),
    )
    expect(nav.replace).toHaveBeenCalledTimes(2)
  })

  it('ignores a highlight for an unknown flower', async () => {
    nav.query = 'highlight=nope.unknown'
    render(<AchievementGallery />, { wrapper })
    await screen.findByRole('heading', { name: 'Trang viết đầu tiên' })
    expect(
      screen.queryByRole('region', { name: 'Chi tiết dấu mốc' }),
    ).not.toBeInTheDocument()
    expect(
      document.querySelector('[data-highlighted="true"]'),
    ).not.toBeInTheDocument()
  })

  it('never suggests a latest flower when none is earned', async () => {
    api.getAchievements.mockResolvedValue({
      collection: gardenFixture(false),
      etag: '"0"',
    })
    render(<AchievementGallery />, { wrapper })
    expect(
      await screen.findByRole('button', { name: 'Xem đóa hoa vừa nở' }),
    ).toBeDisabled()
    expect(screen.getByText('0 hoa đã nở')).toBeVisible()
  })
})
