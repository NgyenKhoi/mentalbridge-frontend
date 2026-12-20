import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { HomeNextStep } from '@/features/assessment/api/care-contract'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  isMamFeatureHiding,
  isMamFeatureSuppressed,
} from '@/features/mam/mam-suppression'
import { getMamPageTarget } from '@/features/mam/use-mam-target'
import { getCareProfile } from '@/features/assessment/api/browser-care'
import { ApiError } from '@/lib/api/api-error'
import { HomeHub } from './HomeHub'
import { getHomeNextStep } from './browser-home-next-step'
import { homeDestination } from './home-destination'
import {
  homeFirstUseFixture,
  homeJourneyFixture,
  homeNextStepFixture,
  homePlanFixture,
} from './testing/home-next-step-fixture'

const location = vi.hoisted(() => ({ query: '' }))
const router = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.query),
}))
vi.mock('./browser-home-next-step', () => ({ getHomeNextStep: vi.fn() }))
vi.mock('@/features/assessment/api/browser-care', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/assessment/api/browser-care')
  >()),
  getCareProfile: vi.fn(),
}))
vi.mock('./home-destination', () => ({ homeDestination: vi.fn() }))
vi.mock('./HomeScreeningNotice', () => ({ HomeScreeningNotice: () => null }))
const review = vi.hoisted(() => ({ exists: true }))
vi.mock('./HomeReviewEntry', async () => {
  const { useEffect } = await import('react')
  return {
    HomeReviewEntry: ({
      onResolved,
    }: {
      onResolved?: (exists: boolean) => void
    }) => {
      useEffect(() => onResolved?.(review.exists), [onResolved])
      return review.exists ? <div>review-entry</div> : null
    },
  }
})
vi.mock('./HomeLookBackEntry', () => ({
  HomeLookBackEntry: () => <div>look-back-entry</div>,
}))
vi.mock('./HomeGreeting', () => ({
  HomeGreeting: () => (
    <header data-testid="home-greeting">Chào buổi sáng</header>
  ),
}))
vi.mock('./HomeResources', () => ({
  HomeResources: ({
    loading,
    summonable,
  }: {
    loading: boolean
    summonable: boolean
  }) => (
    <section
      aria-label="Tài nguyên gợi ý"
      data-loading={loading}
      data-summonable={summonable}
    >
      Tài nguyên gợi ý
    </section>
  ),
}))
vi.mock('./HomeUpcomingAppointment', () => ({
  HomeUpcomingAppointment: ({ summonable }: { summonable: boolean }) => (
    <section aria-label="Buổi hẹn sắp tới" data-summonable={summonable}>
      Buổi hẹn sắp tới
    </section>
  ),
}))
vi.mock('./HomeEmotionSection', async () => {
  const { useState } = await import('react')
  return {
    HomeEmotionSection: ({ onPersisted }: { onPersisted: () => void }) => {
      const [saved, setSaved] = useState(false)
      return (
        <section aria-label="Cảm xúc">
          <button
            onClick={() => {
              setSaved(true)
              onPersisted()
            }}
          >
            {saved ? 'Đã ghi nhận thử nghiệm' : 'Lưu cảm xúc thử nghiệm'}
          </button>
        </section>
      )
    },
  }
})
vi.mock('@/features/emotion-check-in/PlanEmotionCheckIn', () => ({
  PlanEmotionCheckIn: ({ onPersisted }: { onPersisted: () => void }) => (
    <button onClick={onPersisted}>Lưu cảm xúc trong kế hoạch</button>
  ),
}))

beforeEach(() => {
  vi.clearAllMocks()
  review.exists = true
  location.query = ''
  vi.mocked(homeDestination).mockResolvedValue({})
  vi.mocked(getHomeNextStep).mockResolvedValue(homeFirstUseFixture())
})

describe('HomeHub', () => {
  it('sends a pending anonymous-result save to the claim step once a profile exists (Google sign-in lands here), and nothing else', async () => {
    const { unmount } = render(<HomeHub />)
    expect(router.replace).not.toHaveBeenCalled()
    expect(getCareProfile).not.toHaveBeenCalled()
    unmount()

    window.localStorage.setItem(
      'mentalbridge.anonymous-claim',
      JSON.stringify({
        expiresAt: Date.now() + 60_000,
        email: 'member@example.com',
      }),
    )
    vi.mocked(getCareProfile).mockResolvedValueOnce({
      displayName: 'An',
    } as never)
    render(<HomeHub />)
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        '/assessment/anonymous/claim',
      ),
    )
    expect(
      screen.queryByRole('dialog', { name: /đang chờ/ }),
    ).not.toBeInTheDocument()
    window.localStorage.removeItem('mentalbridge.anonymous-claim')
  })

  it.each([
    ['no profile yet', () => Promise.resolve(null)],
    [
      'PROFILE_NOT_FOUND',
      () =>
        Promise.reject(
          new ApiError({
            message: 'Not found',
            status: 404,
            code: 'PROFILE_NOT_FOUND',
          } as never),
        ),
    ],
  ])(
    'explains a waiting anonymous result and leads to the in-flow profile step (%s)',
    async (_case, profile) => {
      window.localStorage.setItem(
        'mentalbridge.anonymous-claim',
        JSON.stringify({
          expiresAt: Date.now() + 60_000,
          email: 'member@example.com',
        }),
      )
      vi.mocked(getCareProfile).mockImplementationOnce(profile as never)
      render(<HomeHub />)
      const dialog = await screen.findByRole('dialog', {
        name: 'Bài sàng lọc bạn vừa làm đang chờ',
      })
      expect(
        within(dialog).getByRole('link', { name: 'Hoàn thiện hồ sơ' }),
      ).toHaveAttribute('href', '/initial-check')
      expect(router.replace).not.toHaveBeenCalled()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Để sau' }))
      // The marker stays: the result can still be saved until it expires.
      expect(
        window.localStorage.getItem('mentalbridge.anonymous-claim'),
      ).not.toBeNull()
      window.localStorage.removeItem('mentalbridge.anonymous-claim')
    },
  )

  it('keeps every section in approved reading order while the next step loads', () => {
    vi.mocked(getHomeNextStep).mockReturnValue(new Promise(() => {}))
    const { container } = render(<HomeHub />)
    const nodes = [
      screen.getByTestId('home-greeting'),
      screen.getByRole('region', { name: 'Đang tải bước tiếp theo' }),
      screen.getByRole('region', { name: 'Cảm xúc' }),
      screen.getByRole('region', { name: 'Tài nguyên gợi ý' }),
      screen.getByRole('region', { name: 'Buổi hẹn sắp tới' }),
    ]
    nodes.slice(1).forEach((node, index) => {
      expect(
        nodes[index].compareDocumentPosition(node) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })
    expect(nodes[1]).toHaveAttribute('aria-busy', 'true')
    expect(nodes[3]).toHaveAttribute('data-loading', 'true')
    expect(container.querySelector('.home-hub')).toHaveAttribute(
      'data-home-motion',
      'off',
    )
    expect(
      screen.getByRole('button', { name: 'Lưu cảm xúc thử nghiệm' }),
    ).toBeVisible()
    expect(
      screen.queryByText(/Chuỗi hiện tại|Kết quả sàng lọc|Nhìn lại cảm xúc/),
    ).toBeNull()
  })

  it('keeps the full emotion card and saved acknowledgement mounted while re-reading the next step', async () => {
    render(<HomeHub />)
    await screen.findByRole('link', { name: 'Bắt đầu bài sàng lọc' })
    const card = screen.getByRole('region', { name: 'Cảm xúc' })
    let finish!: (value: HomeNextStep) => void
    vi.mocked(getHomeNextStep).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Lưu cảm xúc thử nghiệm' }),
    )
    await waitFor(() => expect(getHomeNextStep).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('region', { name: 'Cảm xúc' })).toBe(card)
    expect(
      screen.getByRole('button', { name: 'Đã ghi nhận thử nghiệm' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('region', { name: 'Đang tải bước tiếp theo' }),
    ).toBeNull()
    finish(homeNextStepFixture({ plan: homePlanFixture('TODAY_DONE') }))
    await screen.findByText('Hôm nay bạn xong việc rồi nè')
    expect(screen.getByRole('region', { name: 'Cảm xúc' })).toBe(card)
    expect(
      screen.getByRole('button', { name: 'Đã ghi nhận thử nghiệm' }),
    ).toBeVisible()
  })

  it('opens the existing plan emotion task instead of the band and duplicate full emotion row', async () => {
    location.query = 'occurrenceId=invalid'
    render(<HomeHub />)
    expect(
      await screen.findByRole('button', { name: 'Lưu cảm xúc trong kế hoạch' }),
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Về trang chính' }),
    ).toHaveAttribute('href', '/dashboard')
    expect(screen.queryByRole('region', { name: 'Bước tiếp theo' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Cảm xúc' })).toBeNull()
    // The check-in is a Mầm no-interrupt zone: no page or card targets.
    expect(getMamPageTarget()).toBeNull()
    expect(
      screen.getByRole('region', { name: 'Tài nguyên gợi ý' }),
    ).toHaveAttribute('data-summonable', 'false')
    expect(
      screen.getByRole('region', { name: 'Buổi hẹn sắp tới' }),
    ).toHaveAttribute('data-summonable', 'false')
  })

  it('registers the dashboard page target outside the check-in', async () => {
    render(<HomeHub />)
    await waitFor(() => expect(getMamPageTarget()?.kind).toBe('dashboard.page'))
    expect(
      screen.getByRole('region', { name: 'Tài nguyên gợi ý' }),
    ).toHaveAttribute('data-summonable', 'true')
  })

  it('keeps other sections usable during an error and retries the owner read', async () => {
    vi.mocked(getHomeNextStep).mockRejectedValueOnce(new Error('Unavailable'))
    render(<HomeHub />)
    await screen.findByText('Chưa tải được bước tiếp theo.')
    expect(
      screen.getByRole('region', { name: 'Tài nguyên gợi ý' }),
    ).toBeVisible()
    expect(screen.getByRole('region', { name: 'Cảm xúc' })).toBeVisible()
    expect(
      screen.getByRole('region', { name: 'Buổi hẹn sắp tới' }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await screen.findByRole('link', { name: 'Bắt đầu bài sàng lọc' })
    expect(getHomeNextStep).toHaveBeenCalledTimes(2)
  })

  it.each([null, homePlanFixture('DO_TODAY')])(
    'keeps safety first without hiding ordinary dashboard sections (plan: %s)',
    async (plan) => {
      vi.mocked(getHomeNextStep).mockResolvedValue(
        homeNextStepFixture({
          journey: homeJourneyFixture({ nextAction: 'REVIEW_SAFETY_SUPPORT' }),
          plan,
        }),
      )
      const { container } = render(<HomeHub />)
      await screen.findByRole('link', { name: 'Xem nơi hỗ trợ' })
      // Mầm stays in her corner, still and silent: suppressed, not hidden (owner 2026-11-30).
      expect(isMamFeatureSuppressed()).toBe(true)
      expect(isMamFeatureHiding()).toBe(false)
      expect(container.querySelector('.home-hub')).toHaveAttribute(
        'data-home-motion',
        'off',
      )
      expect(container.querySelector('.home-hub')).toHaveAttribute(
        'data-page-motion',
        'off',
      )
      for (const name of ['Cảm xúc', 'Tài nguyên gợi ý', 'Buổi hẹn sắp tới'])
        expect(screen.getByRole('region', { name })).toBeVisible()
      expect(
        screen.queryByRole('navigation', { name: 'Hành động nhanh' }),
      ).toBeNull()
      for (const name of ['Tài nguyên gợi ý', 'Buổi hẹn sắp tới'])
        expect(screen.getByRole('region', { name })).toHaveAttribute(
          'data-summonable',
          'false',
        )
      expect(
        screen
          .getByRole('region', { name: 'Bước tiếp theo' })
          .compareDocumentPosition(
            screen.getByRole('region', { name: 'Cảm xúc' }),
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      if (plan)
        expect(
          screen.getByRole('link', { name: 'Mở kế hoạch' }),
        ).toHaveAttribute('href', '/support-plan')
    },
  )

  it('shows the review entry on the ordinary Home and hides it on the safety Home', async () => {
    const ordinary = render(<HomeHub />)
    await screen.findByRole('link', { name: 'Bắt đầu bài sàng lọc' })
    expect(screen.getByText('review-entry')).toBeInTheDocument()
    // The reassessment review wins; the journey entry never shows beside it.
    expect(screen.queryByText('look-back-entry')).not.toBeInTheDocument()
    ordinary.unmount()

    vi.mocked(getHomeNextStep).mockResolvedValue(
      homeNextStepFixture({
        journey: homeJourneyFixture({ nextAction: 'REVIEW_SAFETY_SUPPORT' }),
      }),
    )
    render(<HomeHub />)
    await screen.findByRole('link', { name: 'Xem nơi hỗ trợ' })
    expect(screen.queryByText('review-entry')).not.toBeInTheDocument()
    expect(screen.queryByText('look-back-entry')).not.toBeInTheDocument()
  })

  it('offers the stress session on every ordinary Home, after the emotion section, and hides it on safety Home and in the plan emotion task', async () => {
    const ordinary = render(<HomeHub />)
    const entry = await screen.findByRole('region', { name: 'Đang căng?' })
    expect(
      within(entry).getByRole('link', { name: 'Gỡ ngay' }),
    ).toHaveAttribute('href', '/go-stress')
    expect(within(entry).queryByRole('link', { name: /Cứu nguy/ })).toBeNull()
    expect(
      screen
        .getByRole('region', { name: 'Cảm xúc' })
        .compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    ordinary.unmount()

    vi.mocked(getHomeNextStep).mockResolvedValue(
      homeNextStepFixture({
        journey: homeJourneyFixture({ nextAction: 'REVIEW_SAFETY_SUPPORT' }),
      }),
    )
    const safety = render(<HomeHub />)
    await screen.findByRole('link', { name: 'Xem nơi hỗ trợ' })
    expect(screen.queryByRole('region', { name: 'Đang căng?' })).toBeNull()
    safety.unmount()

    vi.mocked(getHomeNextStep).mockResolvedValue(homeFirstUseFixture())
    location.query = 'occurrenceId=invalid'
    render(<HomeHub />)
    await screen.findByRole('button', { name: 'Lưu cảm xúc trong kế hoạch' })
    expect(screen.queryByRole('region', { name: 'Đang căng?' })).toBeNull()
  })

  it('shows the journey entry when there is no saved review', async () => {
    review.exists = false
    render(<HomeHub />)
    expect(await screen.findByText('look-back-entry')).toBeInTheDocument()
    expect(screen.queryByText('review-entry')).not.toBeInTheDocument()
  })

  it('reads fresh owner state after leaving and returning Home', async () => {
    const view = render(<HomeHub />)
    await screen.findByRole('link', { name: 'Bắt đầu bài sàng lọc' })
    view.unmount()
    vi.mocked(getHomeNextStep).mockResolvedValue(
      homeNextStepFixture({ plan: homePlanFixture('TODAY_DONE') }),
    )
    render(<HomeHub />)
    await screen.findByText('Hôm nay bạn xong việc rồi nè')
    expect(getHomeNextStep).toHaveBeenCalledTimes(2)
    expect(vi.mocked(getHomeNextStep).mock.calls[0][0]).toBeInstanceOf(
      AbortSignal,
    )
    expect(vi.mocked(getHomeNextStep).mock.calls[0][0]?.aborted).toBe(true)
  })

  it.each([
    'occurrenceId=invalid',
    'occurrenceId=30000000-0000-4000-8000-000000000641&actionId=20000000-0000-4000-8000-000000000641&localDate=2026-10-22',
  ])('keeps safety help ahead of a plan emotion URL (%s)', async (query) => {
    location.query = query
    vi.mocked(getHomeNextStep).mockResolvedValue(
      homeNextStepFixture({
        journey: homeJourneyFixture({ nextAction: 'REVIEW_SAFETY_SUPPORT' }),
        plan: homePlanFixture('DO_TODAY'),
      }),
    )
    render(<HomeHub />)
    expect(
      await screen.findByRole('link', { name: 'Xem nơi hỗ trợ' }),
    ).toHaveAttribute('href', '/safety-directory')
    expect(screen.getByRole('link', { name: /^Gọi / })).toHaveAttribute(
      'href',
      expect.stringMatching(/^tel:/),
    )
    expect(
      screen.queryByRole('region', { name: 'Cảm xúc trong kế hoạch' }),
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Lưu cảm xúc trong kế hoạch' }),
    ).toBeNull()
  })
})
