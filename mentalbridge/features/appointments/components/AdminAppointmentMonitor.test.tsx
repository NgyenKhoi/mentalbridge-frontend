import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const appointmentClient = vi.hoisted(() => ({ search: vi.fn() }))
vi.mock('../api/browser-admin-appointments', () => ({
  browserAdminAppointments: appointmentClient,
}))
vi.mock('@/features/auth/api/use-account-labels', () => ({
  useAccountLabels: () => ({}),
}))
vi.mock('./AdminAppointmentDisputes', () => ({
  default: () => <h2>Hàng đợi báo lỗi</h2>,
}))

import AdminAppointmentMonitor from './AdminAppointmentMonitor'

const item = {
  appointmentId: '11111111-1111-4111-8111-111111111111',
  availabilitySlotId: '22222222-2222-4222-8222-222222222222',
  userAccountId: '33333333-3333-4333-8333-333333333333',
  specialistAccountId: '44444444-4444-4444-8444-444444444444',
  status: 'CONFIRMED' as const,
  modality: 'IN_APP_CHAT' as const,
  scheduledStartAt: '2026-10-06T10:00:00Z',
  scheduledEndAt: '2026-10-06T11:00:00Z',
  timezone: 'Asia/Ho_Chi_Minh',
  requestedAt: '2026-10-01T10:00:00Z',
  decisionDeadlineAt: '2026-10-02T10:00:00Z',
  decidedAt: '2026-10-01T11:00:00Z',
  decisionReasonCode: 'SPECIALIST_ACCEPTED',
  cancelledAt: null,
  cancellationReasonCode: null,
  cancellationCreditOutcome: null,
  sessionEndedAt: null,
  sessionSettledAt: null,
  sessionOutcome: null,
  sessionOutcomeReasonCode: null,
  settlementState: 'HELD' as const,
  updatedAt: '2026-10-01T11:00:00Z',
  version: 1,
}

const liveItem = {
  ...item,
  appointmentId: '55555555-5555-4555-8555-555555555555',
  status: 'IN_PROGRESS' as const,
}

function page(items: unknown[], nextCursor: string | null = null) {
  return {
    source: 'CONSULTATION',
    dataState: 'CURRENT',
    generatedAt: '2026-10-05T10:00:00Z',
    queryFrom: '2026-09-05T00:00:00Z',
    queryTo: '2026-11-05T00:00:00Z',
    items,
    count: items.length,
    nextCursor,
  }
}

beforeEach(() => {
  appointmentClient.search.mockReset()
  appointmentClient.search.mockImplementation(
    async (params: { status?: string }) =>
      params.status === 'IN_PROGRESS' ? page([]) : page([item], 'next-page'),
  )
})

describe('AdminAppointmentMonitor', () => {
  it('renders only authoritative facts with Vietnamese labels', async () => {
    const { container } = render(<AdminAppointmentMonitor />)
    const queue = await screen.findByRole('region', {
      name: 'Danh sách lịch hẹn',
    })
    expect(within(queue).getByText('Đã xác nhận')).toBeVisible()
    expect(within(queue).getByText('Đang giữ lượt')).toBeVisible()
    expect(within(queue).getByText(/Người dùng:/)).toBeVisible()
    expect(
      screen.getByRole('button', { name: /Tất cả\s*1/ }),
    ).toBeInTheDocument()
    for (const invented of [
      'Thân chủ',
      'BS.',
      'EMR',
      'sàng lọc',
      'Hợp lệ',
      'Mã hóa',
      'CONFIRMED',
      '#11111111',
    ])
      expect(container).not.toHaveTextContent(invented)
  })

  it('shows sessions in progress and their empty state', async () => {
    const { unmount } = render(<AdminAppointmentMonitor />)
    expect(
      await screen.findByText('Hiện không có phiên nào đang diễn ra'),
    ).toBeVisible()
    unmount()

    appointmentClient.search.mockImplementation(
      async (params: { status?: string }) =>
        params.status === 'IN_PROGRESS' ? page([liveItem]) : page([item], null),
    )
    render(<AdminAppointmentMonitor />)
    const live = await screen.findByRole('region', { name: /Đang diễn ra/ })
    expect(await within(live).findByRole('list')).toBeVisible()
    expect(within(live).getByText('1')).toBeVisible()
    expect(appointmentClient.search).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'IN_PROGRESS' }),
    )
  })

  it('opens the dispute queue inside the appointments page', async () => {
    const user = userEvent.setup()
    render(<AdminAppointmentMonitor />)
    await user.click(
      await screen.findByRole('button', { name: 'Báo lỗi buổi tư vấn' }),
    )
    expect(screen.getByText('Hàng đợi báo lỗi')).toBeVisible()
  })

  it('applies bounded filters and follows the server cursor', async () => {
    const user = userEvent.setup()
    render(<AdminAppointmentMonitor />)
    await screen.findByText('Đang giữ lượt', { selector: 'span' })
    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'CONFIRMED')
    await user.selectOptions(screen.getByLabelText('Hình thức'), 'IN_APP_CHAT')
    await user.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }))
    await waitFor(() =>
      expect(
        appointmentClient.search.mock.calls.some(
          ([params]) => params.status === 'CONFIRMED',
        ),
      ).toBe(true),
    )
    const filtered = appointmentClient.search.mock.calls
      .map(([params]) => params)
      .find((params) => params.status === 'CONFIRMED')
    expect(filtered).toMatchObject({
      status: 'CONFIRMED',
      modality: 'IN_APP_CHAT',
      limit: 20,
    })
    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() =>
      expect(
        appointmentClient.search.mock.calls.some(
          ([params]) => params.cursor === 'next-page',
        ),
      ).toBe(true),
    )
  })

  it('keeps cursor navigation bound to the last applied filters', async () => {
    const user = userEvent.setup()
    render(<AdminAppointmentMonitor />)
    await screen.findByText('Đang giữ lượt', { selector: 'span' })

    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'CONFIRMED')
    await user.click(screen.getByRole('button', { name: 'Áp dụng bộ lọc' }))
    await waitFor(() =>
      expect(
        appointmentClient.search.mock.calls.some(
          ([params]) => params.status === 'CONFIRMED',
        ),
      ).toBe(true),
    )

    await user.selectOptions(screen.getByLabelText('Trạng thái'), 'CANCELLED')
    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() =>
      expect(
        appointmentClient.search.mock.calls.some(
          ([params]) => params.cursor === 'next-page',
        ),
      ).toBe(true),
    )
    const paged = appointmentClient.search.mock.calls
      .map(([params]) => params)
      .find((params) => params.cursor === 'next-page')
    expect(paged).toMatchObject({ status: 'CONFIRMED' })

    await user.click(screen.getByRole('button', { name: 'Trang trước' }))
    await waitFor(() => {
      const last = appointmentClient.search.mock.calls.at(-1)![0]
      expect(last).toMatchObject({ status: 'CONFIRMED' })
      expect(last).not.toHaveProperty('cursor')
    })
  })

  it('shows owner unavailability explicitly and does not retain stale rows', async () => {
    appointmentClient.search.mockRejectedValue(new Error('offline'))
    render(<AdminAppointmentMonitor />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể tải lịch hẹn',
    )
    expect(screen.queryByText('Đang giữ lượt')).not.toBeInTheDocument()
  })
})
