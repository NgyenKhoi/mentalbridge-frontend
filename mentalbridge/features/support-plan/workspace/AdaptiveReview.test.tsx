import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adaptiveReviewFixture } from '../testing/adaptive-review-fixture'
import { nativeSupportPlanFixture } from '../testing/native-support-plan-fixture'
import AdaptiveReview from './AdaptiveReview'

const api = vi.hoisted(() => ({
  getAdaptiveSupportPlanReview: vi.fn(),
  confirmAdaptiveReviewOption: vi.fn(),
}))
vi.mock('../api/browser-support-plan-actions', () => api)
vi.mock('@/features/emotion-check-in/api/browser-emotion-check-in', () => ({
  getEmotionCheckInProgress: vi.fn().mockRejectedValue(new Error('none')),
}))

const label = 'Lập kế hoạch mới từ kết quả đánh giá'

function renderReview(
  props: Partial<Parameters<typeof AdaptiveReview>[0]> = {},
) {
  return render(
    <AdaptiveReview
      plan={nativeSupportPlanFixture()}
      locked={false}
      onApplied={vi.fn()}
      onDiscardDraft={vi.fn()}
      onRefreshPlan={vi.fn()}
      {...props}
    />,
  )
}

describe('AdaptiveReview new plan from the reassessment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAdaptiveSupportPlanReview.mockResolvedValue(adaptiveReviewFixture())
  })

  it('offers a new plan from the reassessment result when one is ready', async () => {
    const onProposeReplacement = vi.fn()
    renderReview({ onProposeReplacement })
    fireEvent.click(
      await screen.findByRole('radio', { name: /Lập kế hoạch mới/ }),
    )
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(onProposeReplacement).toHaveBeenCalledTimes(1)
    // Keeping the rhythm stays one of the options.
    expect(
      screen.getByText('Giữ kế hoạch này thêm 14 ngày', { exact: false }),
    ).toBeInTheDocument()
  })

  it('hides it without a completed reassessment', async () => {
    api.getAdaptiveSupportPlanReview.mockResolvedValue({
      ...adaptiveReviewFixture(),
      reassessment: { state: 'NOT_STARTED', reasonCode: null, summary: null },
    })
    renderReview({ onProposeReplacement: vi.fn() })
    await screen.findByText(/Bạn chưa làm bài đánh giá lại/)
    expect(screen.queryByRole('radio', { name: /Lập kế hoạch mới/ })).toBeNull()
  })

  it('hides it when the host does not offer a replacement', async () => {
    renderReview()
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    expect(screen.queryByRole('radio', { name: /Lập kế hoạch mới/ })).toBeNull()
  })

  it('is disabled while a change is unsaved or running', async () => {
    renderReview({ onProposeReplacement: vi.fn(), locked: true })
    fireEvent.click(
      await screen.findByRole('radio', { name: /Lập kế hoạch mới/ }),
    )
    expect(screen.getByRole('button', { name: label })).toBeDisabled()
  })

  it('opens the prepared plan instead of preparing a second one', async () => {
    const onProposeReplacement = vi.fn()
    const onOpenAlternatives = vi.fn()
    renderReview({
      onProposeReplacement,
      onOpenAlternatives,
      pendingDraft: nativeSupportPlanFixture(),
    })
    fireEvent.click(
      await screen.findByRole('radio', { name: /Lập kế hoạch mới/ }),
    )
    expect(screen.getByText(/giữ nguyên \d+ hoạt động đang dùng/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Xem phương án mới' }))
    expect(onOpenAlternatives).toHaveBeenCalledOnce()
    expect(onProposeReplacement).not.toHaveBeenCalled()
  })
})

describe('AdaptiveReview preferred option', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAdaptiveSupportPlanReview.mockResolvedValue(adaptiveReviewFixture())
  })

  const titles = () =>
    screen
      .getAllByRole('radio')
      .map(
        (radio) => radio.closest('label')?.querySelector('strong')?.textContent,
      )

  it('moves the matching Care option first and labels only it', async () => {
    renderReview({ prefer: 'LOWER_WORKLOAD' })
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    expect(titles()[0]).toMatch(/^Làm nhẹ bớt/)
    expect(screen.getAllByText('Hợp với điều bạn vừa chọn')).toHaveLength(1)
  })

  it('leaves a professional-support option out of the choices', async () => {
    const review = adaptiveReviewFixture()
    const [keep, lower, professional] = review.options
    api.getAdaptiveSupportPlanReview.mockResolvedValue({
      ...review,
      options: [professional, keep, lower],
    })
    renderReview({ prefer: 'LOWER_WORKLOAD' })
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    expect(titles()[0]).toMatch(/^Làm nhẹ bớt/)
    expect(screen.queryByText(/chuyên gia/i)).not.toBeInTheDocument()
  })

  it('changes nothing when no option has that kind', async () => {
    renderReview()
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    const before = titles()
    cleanup()
    renderReview({ prefer: 'ALTERNATIVE_ACTION' })
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    expect(titles()).toEqual(before)
    expect(screen.queryByText('Hợp với điều bạn vừa chọn')).toBeNull()
  })
})

describe('AdaptiveReview adjust and specialist paths', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAdaptiveSupportPlanReview.mockResolvedValue(adaptiveReviewFixture())
  })

  it('offers adjusting the plan and opens the adjust dialog on request', async () => {
    const onAdjust = vi.fn()
    renderReview({ onAdjust })
    fireEvent.click(
      await screen.findByRole('radio', { name: /Điều chỉnh kế hoạch/ }),
    )
    expect(screen.getByText(/Thay đổi áp dụng từ ngày mai/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Mở phần điều chỉnh' }))
    expect(onAdjust).toHaveBeenCalledOnce()
    expect(api.confirmAdaptiveReviewOption).not.toHaveBeenCalled()
  })

  it('never offers talking to a specialist as a choice', async () => {
    renderReview({ onAdjust: vi.fn() })
    await screen.findByRole('radio', { name: /Điều chỉnh kế hoạch/ })
    expect(screen.queryByRole('radio', { name: /chuyên gia/i })).toBeNull()
    expect(screen.queryByText(/Trao đổi với chuyên gia/)).toBeNull()
  })

  it('keeps one quiet link to specialists when the latest band is moderate or higher', async () => {
    const review = adaptiveReviewFixture()
    const summary = review.reassessment.summary!
    const [phq9, gad7] = summary.screening.trends
    api.getAdaptiveSupportPlanReview.mockResolvedValue({
      ...review,
      reassessment: {
        ...review.reassessment,
        summary: {
          ...summary,
          screening: {
            ...summary.screening,
            trends: [
              {
                ...phq9,
                current: { ...phq9.current!, screeningLevel: 'MODERATE' },
              },
              gad7,
            ],
          },
        },
      },
    })
    renderReview()
    expect(
      await screen.findByRole('link', { name: 'Tìm chuyên gia' }),
    ).toHaveAttribute('href', '/specialists')
  })

  it('shows no specialist link for a mild band', async () => {
    renderReview()
    await screen.findByText('Giữ kế hoạch này thêm 14 ngày', { exact: false })
    expect(screen.queryByRole('link', { name: 'Tìm chuyên gia' })).toBeNull()
  })

  it('says why a new plan waits while a change is unsaved', async () => {
    renderReview({ onProposeReplacement: vi.fn(), locked: true })
    fireEvent.click(
      await screen.findByRole('radio', { name: /Lập kế hoạch mới/ }),
    )
    expect(
      screen.getByRole('button', { name: label }),
    ).toHaveAccessibleDescription(
      'Hãy lưu hoặc hoàn tác thay đổi đang dở trước khi lập kế hoạch mới.',
    )
  })
})
