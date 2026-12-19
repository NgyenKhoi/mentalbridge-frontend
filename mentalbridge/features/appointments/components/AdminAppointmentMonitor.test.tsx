import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const disputes = vi.hoisted(() => ({ disputes: vi.fn() }))
const reports = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('../api/browser-client', () => ({ appointmentBrowserClient: disputes }))
vi.mock('../api/message-reports-browser-client', () => ({
  messageReportsBrowserClient: reports,
}))

import AdminAppointmentMonitor from './AdminAppointmentMonitor'

const dispute = {
  id: '40a7e5d8-7960-42fb-9706-e642f849b78f',
  status: 'OPEN' as const,
  openedByRole: 'USER' as const,
  reasonCode: 'TECHNICAL_FAILURE' as const,
  evidenceType: null,
  evidenceOccurredAt: null,
  openedAt: '2099-09-27T04:00:00Z',
  version: 0,
  evidenceImages: [],
}
const report = (reportId: string) => ({
  reportId,
  conversationId: '10a7e5d8-7960-42fb-9706-e642f849b78f',
  messageId: '20a7e5d8-7960-42fb-9706-e642f849b78f',
  reason: 'HARASSMENT' as const,
  state: 'OPEN' as const,
  resolution: null,
  createdAt: '2099-09-27T04:00:00Z',
  updatedAt: '2099-09-27T04:00:00Z',
})

beforeEach(() => {
  vi.clearAllMocks()
  disputes.disputes.mockResolvedValue({ items: [dispute], count: 1 })
  reports.list.mockResolvedValue({
    items: [
      report('30a7e5d8-7960-42fb-9706-e642f849b78f'),
      report('31a7e5d8-7960-42fb-9706-e642f849b78f'),
    ],
    count: 2,
  })
})

describe('AdminAppointmentMonitor', () => {
  it('shows only the two moderation sections, each with its open count', async () => {
    render(<AdminAppointmentMonitor />)
    const errors = await screen.findByRole('region', {
      name: /Báo lỗi buổi tư vấn/,
    })
    const messages = screen.getByRole('region', { name: /Báo cáo tin nhắn/ })
    expect(
      await within(errors).findByLabelText('1 đang chờ xử lý'),
    ).toBeVisible()
    expect(
      await within(messages).findByLabelText('2 đang chờ xử lý'),
    ).toBeVisible()
    // The appointment list, its filters and the detail aside are gone.
    expect(screen.queryByLabelText('Trạng thái')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Áp dụng bộ lọc' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: 'Danh sách lịch hẹn' }),
    ).not.toBeInTheDocument()
  })

  it('shows each section owner unavailability without a count or a false empty state', async () => {
    disputes.disputes.mockRejectedValue(new Error('offline'))
    reports.list.mockRejectedValue(new Error('offline'))
    render(<AdminAppointmentMonitor />)
    expect(
      await screen.findByText(
        'Chưa thể tải hàng đợi xem xét. Vui lòng thử lại.',
      ),
    ).toBeVisible()
    expect(
      await screen.findByText(
        'Chưa thể tải báo cáo tin nhắn. Vui lòng thử lại.',
      ),
    ).toBeVisible()
    expect(screen.queryByLabelText(/đang chờ xử lý$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Không có .* nào đang chờ xử lý/)).toBeNull()
  })
})
