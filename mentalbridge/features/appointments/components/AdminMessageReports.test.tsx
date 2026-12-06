import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'

const client = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  resolve: vi.fn(),
}))
vi.mock('../api/message-reports-browser-client', () => ({
  messageReportsBrowserClient: client,
}))

import AdminMessageReports from './AdminMessageReports'

const summary = {
  reportId: '30a7e5d8-7960-42fb-9706-e642f849b78f',
  conversationId: '10a7e5d8-7960-42fb-9706-e642f849b78f',
  messageId: '20a7e5d8-7960-42fb-9706-e642f849b78f',
  reason: 'HARASSMENT' as const,
  state: 'OPEN' as const,
  resolution: null,
  createdAt: '2099-09-27T04:00:00Z',
  updatedAt: '2099-09-27T04:00:00Z',
}
const detail = {
  ...summary,
  context: 'Họ nhắn nhiều lần dù tôi đã từ chối',
  message: {
    messageId: summary.messageId,
    senderId: '50a7e5d8-7960-42fb-9706-e642f849b78f',
    content: '<img src=x onerror=alert(1)> xin chào',
    sentAt: '2099-09-27T03:00:00Z',
    state: 'VISIBLE' as const,
    deletedAt: null,
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  client.list.mockResolvedValue({ items: [summary], count: 1 })
  client.detail.mockResolvedValue(detail)
})

async function openDetail(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Xem chi tiết' }))
  await screen.findByText('Tin nhắn bị báo cáo')
}

describe('AdminMessageReports', () => {
  it('lists reports with Vietnamese reasons and reports the open count', async () => {
    const onOpenCount = vi.fn()
    render(<AdminMessageReports onOpenCount={onOpenCount} />)
    expect(await screen.findByText('Quấy rối')).toBeVisible()
    expect(client.list).toHaveBeenCalledWith('OPEN')
    await waitFor(() => expect(onOpenCount).toHaveBeenLastCalledWith(1))
  })

  it('shows empty and error states', async () => {
    client.list.mockResolvedValueOnce({ items: [], count: 0 })
    const { unmount } = render(<AdminMessageReports />)
    expect(
      await screen.findByText('Không có báo cáo tin nhắn nào đang chờ xử lý.'),
    ).toBeVisible()
    unmount()
    client.list.mockRejectedValueOnce(new Error('offline'))
    render(<AdminMessageReports />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể tải báo cáo tin nhắn',
    )
    expect(screen.queryByText(/Không có báo cáo/)).not.toBeInTheDocument()
  })

  it('switches to resolved reports and shows the recorded resolution', async () => {
    const user = userEvent.setup()
    render(<AdminMessageReports />)
    await screen.findByText('Quấy rối')
    client.list.mockResolvedValueOnce({
      items: [{ ...summary, state: 'RESOLVED', resolution: 'MESSAGE_REMOVED' }],
      count: 1,
    })
    await user.click(screen.getByRole('button', { name: 'Đã xử lý' }))
    expect(await screen.findByText('Gỡ tin nhắn')).toBeVisible()
    expect(client.list).toHaveBeenLastCalledWith('RESOLVED')
  })

  it('renders message content as plain text with context', async () => {
    const user = userEvent.setup()
    const { container } = render(<AdminMessageReports />)
    await openDetail(user)
    expect(
      screen.getByText('<img src=x onerror=alert(1)> xin chào'),
    ).toBeVisible()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText(detail.context)).toBeVisible()
  })

  it('names the deletion time of a removed message', async () => {
    client.detail.mockResolvedValue({
      ...detail,
      message: {
        ...detail.message,
        state: 'DELETED',
        deletedAt: '2099-09-27T05:00:00Z',
      },
    })
    const user = userEvent.setup()
    render(<AdminMessageReports />)
    await openDetail(user)
    expect(screen.getByText(/đã bị xóa lúc/)).toBeVisible()
  })

  it('requires a reason and shows why instead of disabling', async () => {
    const user = userEvent.setup()
    render(<AdminMessageReports />)
    await openDetail(user)
    await user.click(
      screen.getByRole('button', { name: 'Ghi nhận quyết định' }),
    )
    expect(
      screen.getByText('Nhập lý do xử lý trước khi ghi nhận.'),
    ).toBeVisible()
    expect(client.resolve).not.toHaveBeenCalled()
  })

  it('resolves with a stable key across a retry of the same decision', async () => {
    const user = userEvent.setup()
    const onOpenCount = vi.fn()
    client.resolve
      .mockRejectedValueOnce(
        new ApiError({
          message: 'x',
          code: 'REALTIME_UNAVAILABLE',
          status: 503,
        }),
      )
      .mockResolvedValueOnce({
        reportId: summary.reportId,
        state: 'RESOLVED',
        resolution: 'MESSAGE_REMOVED',
        duplicate: false,
      })
    render(<AdminMessageReports onOpenCount={onOpenCount} />)
    await openDetail(user)
    await user.click(screen.getByRole('radio', { name: 'Gỡ tin nhắn' }))
    await user.type(screen.getByLabelText('Lý do xử lý'), 'Vi phạm quy tắc')
    const submit = screen.getByRole('button', { name: 'Ghi nhận quyết định' })
    await user.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lý do bạn nhập được giữ nguyên',
    )
    await user.click(submit)
    expect(
      await screen.findByText('Quyết định đã được ghi nhận.'),
    ).toBeVisible()
    const [first, second] = client.resolve.mock.calls
    expect(first[1]).toEqual({
      resolution: 'MESSAGE_REMOVED',
      reason: 'Vi phạm quy tắc',
    })
    expect(second[2]).toBe(first[2])
    await waitFor(() => expect(onOpenCount).toHaveBeenLastCalledWith(0))
  })

  it('reloads and explains when the report was already resolved', async () => {
    const user = userEvent.setup()
    client.resolve.mockRejectedValue(
      new ApiError({
        message: 'x',
        code: 'REPORT_ALREADY_RESOLVED',
        status: 409,
      }),
    )
    render(<AdminMessageReports />)
    await openDetail(user)
    await user.type(screen.getByLabelText('Lý do xử lý'), 'Đã xem')
    await user.click(
      screen.getByRole('button', { name: 'Ghi nhận quyết định' }),
    )
    expect(await screen.findByText(/đã được xử lý trước đó/)).toBeVisible()
    await waitFor(() => expect(client.list).toHaveBeenCalledTimes(2))
    expect(within(screen.getByRole('list')).getByText('Quấy rối')).toBeVisible()
  })
})
