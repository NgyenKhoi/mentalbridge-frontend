import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getCommunityModerationOverview: vi.fn(),
  createCommunityModerationAction: vi.fn(),
}))
vi.mock('../api/browser-community', () => api)

import AdminCommunityModerationSection from './AdminCommunityModerationSection'

const open = {
  caseId: '30db3d3e-fa1b-4e1e-907c-581e2272c7cd',
  targetType: 'POST' as const,
  targetId: '4b1f3af2-1f09-47a0-97de-d53af155249b',
  state: 'OPEN' as const,
  priority: 'HIGH' as const,
  reportReasons: ['HARASSMENT' as const, 'SPAM' as const],
  reportContexts: ['Bài viết công kích một thành viên'],
  evidence: { content: 'Nội dung bị báo cáo', state: 'ACTIVE', version: 2 },
  actions: [],
  createdAt: '2026-11-06T16:48:59Z',
  updatedAt: '2026-11-06T16:48:59Z',
  version: 0,
}
const resolved = {
  ...open,
  caseId: '5a1f3af2-1f09-47a0-97de-d53af155249b',
  state: 'RESOLVED' as const,
  priority: 'NORMAL' as const,
  reportContexts: [],
  evidence: { content: 'Đã gỡ', state: 'REMOVED', version: 3 },
  actions: [
    {
      actionId: '6a1f3af2-1f09-47a0-97de-d53af155249b',
      action: 'REMOVE' as const,
      reasonCode: 'HARASSMENT',
      actorSubject: '7a1f3af2-1f09-47a0-97de-d53af155249b',
      priorState: 'ACTIVE',
      resultingState: 'REMOVED',
      targetVersion: 3,
      createdAt: '2026-11-07T10:00:00Z',
    },
  ],
}
const summary = {
  source: 'COMMUNITY' as const,
  asOf: '2026-11-08T00:00:00Z',
  openModerationCases: 1,
  totalModerationCases: 2,
}

describe('AdminCommunityModerationSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getCommunityModerationOverview.mockResolvedValue({
      summary,
      cases: [open, resolved],
    })
  })

  it('shows the real summary and the report queue without invented content', async () => {
    const { container } = render(<AdminCommunityModerationSection />)
    expect(await screen.findByText('Báo cáo chờ xử lý')).toBeVisible()
    expect(screen.getByText('Tổng số báo cáo')).toBeVisible()
    expect(
      screen.getByText('Báo cáo chờ xử lý').nextElementSibling,
    ).toHaveTextContent('1')
    expect(
      screen.getByText('Tổng số báo cáo').nextElementSibling,
    ).toHaveTextContent('2')
    expect(screen.getByText('Nội dung bị báo cáo')).toBeVisible()
    expect(screen.getByText('Quấy rối · Spam')).toBeVisible()
    expect(screen.getByText('Ưu tiên cao')).toBeVisible()
    expect(screen.getByText('Bài viết công kích một thành viên')).toBeVisible()
    expect(screen.queryByText('Đã gỡ')).not.toBeInTheDocument()
    for (const removed of [
      '99.4%',
      'EMR',
      'Quét AI',
      'Xuất báo cáo',
      'Chính sách',
      'Nhật ký',
    ])
      expect(container).not.toHaveTextContent(removed)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('shows resolved cases with the action that closed them', async () => {
    const user = userEvent.setup()
    render(<AdminCommunityModerationSection />)
    await user.click(await screen.findByRole('button', { name: 'Đã xử lý' }))
    expect(screen.getByText('Đã gỡ')).toBeVisible()
    expect(screen.getByText(/Gỡ nội dung ·/)).toBeVisible()
  })

  it('applies a contract action with a reason and a stable idempotency key', async () => {
    const user = userEvent.setup()
    api.createCommunityModerationAction.mockResolvedValue({
      ...open,
      state: 'RESOLVED',
    })
    render(<AdminCommunityModerationSection />)
    await screen.findByText('Nội dung bị báo cáo')

    await user.selectOptions(screen.getByLabelText('Hành động'), 'HIDE')
    await user.selectOptions(screen.getByLabelText('Lý do'), 'SPAM')
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))

    await waitFor(() =>
      expect(api.createCommunityModerationAction).toHaveBeenCalledTimes(1),
    )
    expect(api.createCommunityModerationAction).toHaveBeenCalledWith(
      open.caseId,
      { action: 'HIDE', reasonCode: 'SPAM' },
      expect.any(String),
    )
    expect(await screen.findByText('Đã ghi nhận xử lý báo cáo.')).toBeVisible()
    expect(screen.getByText('Không có báo cáo nào cần xử lý')).toBeVisible()
    expect(
      screen.getByText('Báo cáo chờ xử lý').nextElementSibling,
    ).toHaveTextContent('0')
  })

  it('keeps the case and says so when the action fails', async () => {
    const user = userEvent.setup()
    api.createCommunityModerationAction.mockRejectedValue(new Error('409'))
    render(<AdminCommunityModerationSection />)
    await screen.findByText('Nội dung bị báo cáo')

    await user.click(screen.getByRole('button', { name: 'Áp dụng' }))

    expect(await screen.findByText(/Chưa thể ghi nhận xử lý/)).toBeVisible()
    expect(screen.getByText('Nội dung bị báo cáo')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled()
  })

  it('shows the empty queue message', async () => {
    api.getCommunityModerationOverview.mockResolvedValue({
      summary: { ...summary, openModerationCases: 0, totalModerationCases: 0 },
      cases: [],
    })
    render(<AdminCommunityModerationSection />)
    expect(
      await screen.findByText('Không có báo cáo nào cần xử lý'),
    ).toBeVisible()
  })

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup()
    api.getCommunityModerationOverview.mockRejectedValueOnce(new Error('down'))
    render(<AdminCommunityModerationSection />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Chưa thể tải báo cáo')
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Nội dung bị báo cáo')).toBeVisible()
  })
})
