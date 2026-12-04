import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'
import { nativeSupportPlanFixture } from '../testing/native-support-plan-fixture'
import {
  preferenceRefreshReviewFixture,
  refreshAction,
} from '../testing/preference-refresh-fixture'

const api = vi.hoisted(() => ({
  reviewSupportPlanPreferenceRefresh: vi.fn(),
  applySupportPlanPreferenceRefresh: vi.fn(),
}))
const feedback = vi.hoisted(() => ({ showActionToast: vi.fn() }))
vi.mock('../api/browser-support-plan-actions', () => api)
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => feedback,
}))

import PlanPreferenceRefresh from './PlanPreferenceRefresh'

const plan = nativeSupportPlanFixture()
const problem = (status: number, code: string) =>
  new ApiError({ status, code, message: code })

function renderRefresh() {
  const onApplied = vi.fn()
  const onReload = vi.fn()
  render(
    <PlanPreferenceRefresh
      plan={plan}
      revision={3}
      onApplied={onApplied}
      onReload={onReload}
    />,
  )
  return { onApplied, onReload }
}

describe('PlanPreferenceRefresh', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.reviewSupportPlanPreferenceRefresh.mockResolvedValue(
      preferenceRefreshReviewFixture(),
    )
  })

  it('shows what changes from tomorrow by title and keeps today', async () => {
    renderRefresh()
    expect(
      await screen.findByText(
        /thêm Bài thở có hướng dẫn; dừng Đọc ngắn về giấc ngủ\./,
      ),
    ).toBeVisible()
    expect(screen.getByText('Từ ngày mai (06/12):')).toBeVisible()
    expect(screen.getByText('Việc đã làm hôm nay vẫn được giữ.')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Áp dụng từ ngày mai' }),
    ).toBeEnabled()
    expect(api.reviewSupportPlanPreferenceRefresh).toHaveBeenCalledWith(
      plan.supportPlanId,
      plan.version,
      3,
    )
    expect(api.applySupportPlanPreferenceRefresh).not.toHaveBeenCalled()
  })

  it('names rescheduled activities and omits empty parts', async () => {
    api.reviewSupportPlanPreferenceRefresh.mockResolvedValue(
      preferenceRefreshReviewFixture({
        endedActions: [],
        addedActions: [],
        rescheduledActions: [refreshAction('Viết nhật ký', 'JOURNAL')],
      }),
    )
    renderRefresh()
    expect(await screen.findByText(/^đổi lịch Viết nhật ký\.$/)).toBeVisible()
  })

  it('says the activities already fit and offers no apply button when nothing changes', async () => {
    api.reviewSupportPlanPreferenceRefresh.mockResolvedValue(
      preferenceRefreshReviewFixture({
        outcome: 'UNCHANGED',
        endedActions: [],
        addedActions: [],
      }),
    )
    renderRefresh()
    expect(
      await screen.findByText(
        'Hoạt động hiện tại đã phù hợp với lựa chọn mới của bạn.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Áp dụng/ })).toBeNull()
  })

  it('applies once with a key, hands over the returned plan, toasts and does not review again', async () => {
    const user = userEvent.setup()
    const next = { ...plan, version: plan.version + 1 }
    api.applySupportPlanPreferenceRefresh.mockResolvedValue(next)
    const { onApplied } = renderRefresh()
    await user.click(
      await screen.findByRole('button', { name: 'Áp dụng từ ngày mai' }),
    )
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(next))
    expect(api.applySupportPlanPreferenceRefresh).toHaveBeenCalledWith(
      plan.supportPlanId,
      plan.version,
      3,
      expect.any(String),
    )
    expect(feedback.showActionToast).toHaveBeenCalledWith({
      title: 'Đã cập nhật hoạt động từ ngày mai',
    })
    expect(screen.getByText('Đã áp dụng lựa chọn mới')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Áp dụng/ })).toBeNull()
    expect(api.reviewSupportPlanPreferenceRefresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the diff and retries with the same key after a lost reply', async () => {
    const user = userEvent.setup()
    api.applySupportPlanPreferenceRefresh
      .mockRejectedValueOnce(problem(503, 'ENTITLEMENT_UNAVAILABLE'))
      .mockResolvedValue({ ...plan, version: plan.version + 1 })
    renderRefresh()
    await user.click(
      await screen.findByRole('button', { name: 'Áp dụng từ ngày mai' }),
    )
    expect(
      await screen.findByText('Chưa áp dụng được. Hãy thử lại sau giây lát.'),
    ).toBeVisible()
    await user.click(
      screen.getByRole('button', { name: 'Áp dụng từ ngày mai' }),
    )
    await waitFor(() =>
      expect(api.applySupportPlanPreferenceRefresh).toHaveBeenCalledTimes(2),
    )
    const [first, second] = api.applySupportPlanPreferenceRefresh.mock.calls
    expect(second[3]).toBe(first[3])
  })

  it('treats an unchanged answer on apply as nothing to change', async () => {
    const user = userEvent.setup()
    api.applySupportPlanPreferenceRefresh.mockRejectedValue(
      problem(409, 'SUPPORT_PLAN_REFRESH_UNCHANGED'),
    )
    const { onApplied } = renderRefresh()
    await user.click(
      await screen.findByRole('button', { name: 'Áp dụng từ ngày mai' }),
    )
    expect(
      await screen.findByText(
        'Hoạt động hiện tại đã phù hợp với lựa chọn mới của bạn.',
      ),
    ).toBeVisible()
    expect(onApplied).not.toHaveBeenCalled()
  })

  it.each([
    [
      409,
      'SUPPORT_PLAN_REASSESSMENT_REQUIRED',
      /làm bài đánh giá lại trước/,
      'link',
      'Làm bài đánh giá lại',
    ],
    [409, 'SUPPORT_PLAN_NOT_ACTIVE', /tiếp tục kế hoạch trước/, null, null],
    [
      403,
      'SUPPORT_PLAN_ENTITLEMENT_REQUIRED',
      /Gói hiện tại chưa có kế hoạch theo ngày/,
      'link',
      'Nâng cấp Plus',
    ],
  ])(
    'explains %i %s and offers its next step',
    async (status, code, message, role, name) => {
      api.reviewSupportPlanPreferenceRefresh.mockRejectedValue(
        problem(status, code),
      )
      renderRefresh()
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.queryByRole('button', { name: /Áp dụng/ })).toBeNull()
      if (role && name) expect(screen.getByRole(role, { name })).toBeVisible()
    },
  )

  it('reloads when the revision or plan version is stale', async () => {
    const user = userEvent.setup()
    api.reviewSupportPlanPreferenceRefresh.mockRejectedValue(
      problem(409, 'SUPPORT_PLAN_PREFERENCES_STALE'),
    )
    const { onReload } = renderRefresh()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Hãy tải lại/)
    await user.click(screen.getByRole('button', { name: 'Tải lại' }))
    expect(onReload).toHaveBeenCalledOnce()
  })

  it('retries a failed review', async () => {
    const user = userEvent.setup()
    api.reviewSupportPlanPreferenceRefresh.mockRejectedValueOnce(
      problem(503, 'RESOURCE_ELIGIBILITY_UNAVAILABLE'),
    )
    renderRefresh()
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('button', { name: 'Áp dụng từ ngày mai' }),
    ).toBeVisible()
    expect(api.reviewSupportPlanPreferenceRefresh).toHaveBeenCalledTimes(2)
  })
})
