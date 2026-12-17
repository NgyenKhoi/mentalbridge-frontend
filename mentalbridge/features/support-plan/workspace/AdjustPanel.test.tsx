import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SupportPlanV3 } from '../api/support-plan-contract'
import { nativeSupportPlanFixture } from '../testing/native-support-plan-fixture'
import AdjustPanel from './AdjustPanel'

const feedback = vi.hoisted(() => ({ confirm: vi.fn() }))
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => feedback,
}))
vi.mock('./AdaptiveReview', () => ({
  default: () => <p>Nội dung xem lại</p>,
}))

function cycle(
  changes: Partial<NonNullable<SupportPlanV3['cycle']>>,
): SupportPlanV3['cycle'] {
  return {
    policyVersion: 'support-plan-cycle-v1',
    lengthDays: 14,
    timezone: 'Asia/Ho_Chi_Minh',
    cycleNumber: 1,
    startedOn: '2026-10-10',
    reviewDueOn: '2026-10-23',
    currentDay: 4,
    pausedDays: 0,
    state: 'IN_PROGRESS',
    ...changes,
  }
}

function renderAdjust(planCycle: SupportPlanV3['cycle'], dirty = false) {
  render(
    <AdjustPanel
      plan={{ ...nativeSupportPlanFixture(), cycle: planCycle }}
      busy={false}
      dirty={dirty}
      reviewOpen={false}
      schedule={<p>Lịch</p>}
      preferences={<p>Ưu tiên</p>}
      history={<p>Lịch sử</p>}
      onApplied={vi.fn()}
      onDiscardDraft={vi.fn()}
      onRefreshPlan={vi.fn()}
      onProposeReplacement={vi.fn()}
      onReviewReplacement={vi.fn()}
      onConfirmReplacement={vi.fn()}
      onDiscardReplacement={vi.fn()}
      onTogglePause={vi.fn()}
      onEnd={vi.fn()}
    />,
  )
}

describe('AdjustPanel preferences dialog', () => {
  it('says saved preferences can apply from tomorrow on a native plan', () => {
    renderAdjust(cycle({}))
    fireEvent.click(
      screen.getByRole('button', { name: /Điều bạn muốn ưu tiên/ }),
    )
    expect(screen.getByText(/có thể áp dụng từ ngày mai/)).toBeVisible()
    expect(screen.queryByText(/từ chu kỳ kế tiếp/)).toBeNull()
  })

  it('keeps the next-cycle wording for a plan that cannot change mid-cycle', () => {
    render(
      <AdjustPanel
        plan={{
          ...nativeSupportPlanFixture(),
          representationMode: 'V2_RESOURCE_ADAPTER',
        }}
        busy={false}
        dirty={false}
        reviewOpen={false}
        schedule={<p>Lịch</p>}
        preferences={<p>Ưu tiên</p>}
        history={<p>Lịch sử</p>}
        onApplied={vi.fn()}
        onDiscardDraft={vi.fn()}
        onRefreshPlan={vi.fn()}
        onProposeReplacement={vi.fn()}
        onReviewReplacement={vi.fn()}
        onConfirmReplacement={vi.fn()}
        onDiscardReplacement={vi.fn()}
        onTogglePause={vi.fn()}
        onEnd={vi.fn()}
      />,
    )
    fireEvent.click(
      screen.getByRole('button', { name: /Điều bạn muốn ưu tiên/ }),
    )
    expect(screen.getByText(/từ chu kỳ kế tiếp/)).toBeVisible()
  })
})

describe('AdjustPanel what-matters-now card', () => {
  it('leads with the review that is due, shown in the card itself', () => {
    renderAdjust(cycle({ state: 'REVIEW_DUE' }))
    expect(
      screen.getByRole('heading', { name: 'Đã đến lúc xem lại kế hoạch' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Xem lại kế hoạch' }),
    ).toBeNull()
    expect(screen.getByText('Nội dung xem lại')).toBeVisible()
  })

  it('leads with the invite and its date while the cycle runs', () => {
    renderAdjust(cycle({}))
    expect(
      screen.getByRole('heading', { name: /^Lời mời xem lại: .*23\/10$/ }),
    ).toBeVisible()
    expect(
      screen.getAllByRole('button', { name: 'Xem lại kế hoạch' }),
    ).toHaveLength(1)
    expect(screen.queryByText('Nội dung xem lại')).toBeNull()
  })

  it.each([
    ['no cycle', null],
    ['a closed cycle', cycle({ state: 'CLOSED' })],
    ['a cycle without a review date', cycle({ reviewDueOn: null })],
  ])(
    'shows no card with %s and keeps the review entry in the list',
    (_, value) => {
      renderAdjust(value)
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
      expect(
        screen.getAllByRole('button', { name: 'Xem lại kế hoạch' }),
      ).toHaveLength(1)
    },
  )

  it('groups the settings under two named lists', () => {
    renderAdjust(cycle({}))
    expect(
      screen.getByRole('heading', { name: 'Tùy chỉnh chu kỳ' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Hỗ trợ và quản lý' }),
    ).toBeVisible()
    const titles = screen
      .getAllByRole('button')
      .map(
        (button) =>
          button.querySelector('strong')?.textContent ?? button.textContent,
      )
      .filter(
        (text) =>
          text &&
          !/^(Xem lại kế hoạch|Tạm dừng kế hoạch|Kết thúc kế hoạch)$/.test(
            text,
          ),
      )
    expect(titles).toEqual([
      'Lịch và thời lượng',
      'Điều bạn muốn ưu tiên',
      'Phương án khác',
      'Hỗ trợ từ chuyên giaBạn tự chọn và đặt lịch',
      'Các kế hoạch trướcCác chu kỳ đã qua',
      'Tạm dừng hoặc kết thúcKhi cần nghỉ',
    ])
  })

  it('opens every adjustment in one dialog, on the part the row names', () => {
    renderAdjust(cycle({}))
    const schedule = screen.getByRole('button', { name: /Lịch và thời lượng/ })
    expect(schedule).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(schedule)
    expect(
      screen.getByRole('dialog', { name: 'Điều chỉnh kế hoạch' }),
    ).toBeVisible()
    expect(
      screen.getByRole('tab', { name: 'Lịch và thời lượng' }),
    ).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Lịch')).toBeVisible()
    expect(screen.getByText(/Lịch mới áp dụng từ ngày mai/)).toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: 'Điều ưu tiên' }))
    expect(screen.getByText('Ưu tiên')).toBeVisible()
    expect(screen.getByText(/có thể áp dụng từ ngày mai/)).toBeVisible()
    expect(screen.queryByText('Lịch')).toBeNull()

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Điều ưu tiên' }), {
      key: 'ArrowRight',
    })
    expect(
      screen.getByRole('button', { name: 'Xem phương án mới' }),
    ).toBeVisible()
    fireEvent.click(
      screen.getByRole('button', { name: 'Đóng Điều chỉnh kế hoạch' }),
    )
    expect(feedback.confirm).not.toHaveBeenCalled()
  })

  it('opens the alternatives part from its row and prepares one on request', () => {
    const onProposeReplacement = vi.fn()
    render(
      <AdjustPanel
        plan={{ ...nativeSupportPlanFixture(), cycle: cycle({}) }}
        busy={false}
        dirty={false}
        reviewOpen={false}
        schedule={<p>Lịch</p>}
        preferences={<p>Ưu tiên</p>}
        history={<p>Lịch sử</p>}
        onApplied={vi.fn()}
        onDiscardDraft={vi.fn()}
        onRefreshPlan={vi.fn()}
        onProposeReplacement={onProposeReplacement}
        onReviewReplacement={vi.fn()}
        onConfirmReplacement={vi.fn()}
        onDiscardReplacement={vi.fn()}
        onTogglePause={vi.fn()}
        onEnd={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Phương án khác/ }))
    expect(screen.getByRole('tab', { name: 'Phương án khác' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Xem phương án mới' }))
    expect(onProposeReplacement).toHaveBeenCalledOnce()
  })

  it('shows the reason a plan command failed inside the dialog', () => {
    render(
      <AdjustPanel
        plan={{ ...nativeSupportPlanFixture(), cycle: cycle({}) }}
        busy={false}
        dirty={false}
        reviewOpen={false}
        error={
          <p role="alert">
            Hãy làm bài đánh giá lại trước khi xem phương án mới.
          </p>
        }
        schedule={<p>Lịch</p>}
        preferences={<p>Ưu tiên</p>}
        history={<p>Lịch sử</p>}
        onApplied={vi.fn()}
        onDiscardDraft={vi.fn()}
        onRefreshPlan={vi.fn()}
        onProposeReplacement={vi.fn()}
        onReviewReplacement={vi.fn()}
        onConfirmReplacement={vi.fn()}
        onDiscardReplacement={vi.fn()}
        onTogglePause={vi.fn()}
        onEnd={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Phương án khác/ }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Hãy làm bài đánh giá lại trước khi xem phương án mới.',
    )
  })

  it('says why the actions wait while a change is unsaved', () => {
    renderAdjust(cycle({}), true)
    const reason = 'Lưu hoặc bỏ thay đổi đang dở trước khi tiếp tục.'
    const pause = screen.getByText('Tạm dừng kế hoạch')
    expect(pause).toBeDisabled()
    expect(pause).toHaveAccessibleDescription(reason)
    expect(screen.getByText('Kết thúc kế hoạch')).toHaveAccessibleDescription(
      reason,
    )
    fireEvent.click(screen.getByRole('button', { name: /Phương án khác/ }))
    const propose = screen.getByRole('button', { name: 'Xem phương án mới' })
    expect(propose).toBeDisabled()
    expect(propose).toHaveAccessibleDescription(reason)
  })

  it('shows no reason when nothing is unsaved', () => {
    renderAdjust(cycle({}))
    expect(screen.queryByText(/trước khi tiếp tục/)).toBeNull()
    expect(screen.getByText('Tạm dừng kế hoạch')).not.toHaveAttribute(
      'aria-describedby',
    )
  })

  it('asks before closing a dialog that holds unsaved changes', async () => {
    feedback.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    renderAdjust(cycle({}), true)
    fireEvent.click(screen.getByRole('button', { name: /Lịch và thời lượng/ }))
    const close = screen.getByRole('button', {
      name: 'Đóng Điều chỉnh kế hoạch',
    })
    fireEvent.click(close)
    await waitFor(() =>
      expect(feedback.confirm).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Bỏ thay đổi chưa lưu?' }),
      ),
    )
    expect(screen.getByText('Lịch')).toBeVisible()
    fireEvent.click(close)
    await waitFor(() => expect(screen.queryByText('Lịch')).toBeNull())
  })
})
