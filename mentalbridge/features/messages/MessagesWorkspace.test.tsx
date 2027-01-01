import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { appointment } from './fixtures'
import MessagesWorkspace from './MessagesWorkspace'

const nav = vi.hoisted(() => ({ search: '' }))
const api = vi.hoisted(() => ({
  list: vi.fn(),
  assigned: vi.fn(),
  continuity: vi.fn(),
  summaries: vi.fn(),
  eligibility: vi.fn(),
  history: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock('@/features/appointments/api/browser-client', () => ({
  appointmentBrowserClient: { list: api.list, assigned: api.assigned },
}))
vi.mock(
  '@/features/appointments/api/consultation-brief-browser-client',
  () => ({
    consultationBriefBrowserClient: { specialistContinuity: api.continuity },
  }),
)
vi.mock('@/features/appointments/api/session-summary-browser-client', () => ({
  sessionSummaryBrowserClient: { list: api.summaries },
}))
vi.mock('@/features/appointments/api/chat-browser-client', () => ({
  chatEligibility: (...args: unknown[]) => api.eligibility(...args),
  chatHistory: (...args: unknown[]) => api.history(...args),
}))
vi.mock('@/features/appointments/components/AppointmentChatPanel', () => ({
  default: ({ appointmentId }: { appointmentId: string }) => (
    <div data-testid="realtime-chat-panel">{appointmentId}</div>
  ),
}))

const hour = 3_600_000
const at = (ms: number) => new Date(ms).toISOString()
const now = Date.now()

const minhAnhOld = appointment({
  id: 'a-old',
  scheduledStartAt: '2026-10-01T15:00:00Z',
})
const minhAnhLive = appointment({
  id: 'a-live',
  status: 'CONFIRMED',
  sessionOutcome: null,
  scheduledStartAt: at(now + hour),
  scheduledEndAt: at(now + 2 * hour),
})
const vy = appointment({
  id: 'v-1',
  specialistAccountId: 'spec-3',
  specialistDisplayName: 'Lê Thảo Vy',
  scheduledStartAt: '2026-11-01T15:00:00Z',
})
const unopenable = appointment({
  id: 'req',
  status: 'REQUESTED',
  specialistAccountId: 'spec-9',
  specialistDisplayName: 'Chưa duyệt',
})

describe('MessagesWorkspace (USER)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    nav.search = ''
    window.history.replaceState(null, '', '/messages')
    api.list.mockResolvedValue({
      items: [minhAnhOld, vy, minhAnhLive, unopenable],
      count: 4,
    })
    api.summaries.mockResolvedValue({ items: [], count: 0 })
    api.eligibility.mockResolvedValue({
      historyAllowed: true,
      conversationId: 'conv-1',
      scheduledStartAt: '2026-10-01T15:00:00Z',
    })
    api.history.mockResolvedValue({
      items: [
        {
          messageId: 'm1',
          senderId: 'spec-1',
          content: 'Chào bạn, mình là Minh Anh',
          sentAt: '2026-10-01T15:01:00Z',
          state: 'SENT',
        },
      ],
    })
  })

  it('lists experts with session counts, spotlight and only openable chats', async () => {
    render(<MessagesWorkspace />)
    expect(
      await screen.findByRole('heading', { name: 'Tin nhắn với chuyên gia' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Chưa duyệt')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tất cả (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByRole('button', { name: 'Sắp diễn ra (1)' }),
    ).toBeInTheDocument()
    const card = screen.getByTestId('expert-spec-1')
    expect(within(card).getByText('2 buổi')).toBeInTheDocument()
    expect(
      within(card).getByRole('link', {
        name: 'Mở trò chuyện với ThS. Minh Anh',
      }),
    ).toHaveAttribute('href', '/messages?specialist=spec-1')
    expect(
      screen.getByRole('link', { name: /Vào khung trò chuyện/ }),
    ).toHaveAttribute(
      'href',
      '/messages?specialist=spec-1&appointmentId=a-live',
    )
  })

  it('filters by tab and search, and clears the filter from the empty state', async () => {
    render(<MessagesWorkspace />)
    await screen.findByTestId('expert-spec-3')
    fireEvent.click(screen.getByRole('button', { name: 'Sắp diễn ra (1)' }))
    expect(screen.queryByTestId('expert-spec-3')).not.toBeInTheDocument()
    expect(screen.getByTestId('expert-spec-1')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm chuyên gia'), {
      target: { value: 'thảo' },
    })
    expect(screen.getByText('Không có chuyên gia phù hợp')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(screen.getByTestId('expert-spec-3')).toBeInTheDocument()
    expect(screen.getByTestId('expert-spec-1')).toBeInTheDocument()
  })

  it('shows the empty state, and an error with retry', async () => {
    api.list.mockResolvedValueOnce({ items: [], count: 0 })
    const { unmount } = render(<MessagesWorkspace />)
    expect(
      await screen.findByText('Chưa có cuộc trò chuyện nào'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Tìm chuyên gia' }),
    ).toHaveAttribute('href', '/specialists')
    unmount()

    api.list.mockRejectedValueOnce(new Error('down'))
    render(<MessagesWorkspace />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa tải được tin nhắn',
    )
    expect(
      screen.getByRole('heading', { name: 'Tin nhắn với chuyên gia' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByTestId('expert-spec-1')).toBeInTheDocument()
  })

  it('opens an expert on the next session, with history, info and the next-session link', async () => {
    nav.search = 'specialist=spec-1'
    render(<MessagesWorkspace />)
    expect(await screen.findByTestId('realtime-chat-panel')).toHaveTextContent(
      'a-live',
    )
    expect(
      screen.getByRole('heading', { name: 'ThS. Minh Anh' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2 buổi tư vấn')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Tất cả chuyên gia/ }),
    ).toHaveAttribute('href', '/messages')
    expect(
      screen.getByRole('link', { name: /Đặt buổi tiếp theo/ }),
    ).toHaveAttribute('href', '/specialists?specialist=spec-1')
    expect(screen.getByText('Lịch sử các buổi (2)')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Thông tin buổi hẹn' }),
    ).toBeInTheDocument()
  })

  it('says the session summary failed to load, not that none was sent, and retries', async () => {
    api.summaries.mockRejectedValueOnce(new Error('down'))
    nav.search = 'specialist=spec-1'
    render(<MessagesWorkspace />)
    expect(
      await screen.findByText('Chưa tải được tóm tắt và bước tiếp theo.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Chuyên gia chưa gửi tóm tắt cho buổi này.'),
    ).toBeNull()
    expect(screen.queryByText('Chưa có bước tiếp theo.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByText('Chuyên gia chưa gửi tóm tắt cho buổi này.'),
    ).toBeInTheDocument()
    expect(api.summaries).toHaveBeenCalledTimes(2)
  })

  it('resolves a deep link to its expert and session, read-only for an ended one', async () => {
    nav.search = 'appointmentId=a-old'
    render(<MessagesWorkspace />)
    expect(
      await screen.findByText('Chào bạn, mình là Minh Anh'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Phiên đã kết thúc. Khung chat chỉ đọc.'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('realtime-chat-panel')).not.toBeInTheDocument()
    expect(api.eligibility).toHaveBeenCalledWith('a-old', 'history')
    const rail = screen.getByRole('navigation', { name: 'Lịch sử các buổi' })
    const items = within(rail).getAllByRole('button')
    expect(items.some((b) => b.getAttribute('aria-current') === 'true')).toBe(
      true,
    )
  })

  it('switches session, replaces the URL and never keeps the old messages', async () => {
    nav.search = 'specialist=spec-1'
    const replace = vi.spyOn(window.history, 'replaceState')
    render(<MessagesWorkspace />)
    await screen.findByTestId('realtime-chat-panel')
    const rail = screen.getByRole('navigation', { name: 'Lịch sử các buổi' })
    const oldButton = within(rail)
      .getAllByRole('button')
      .filter((b) => !b.hasAttribute('aria-pressed'))
      .find((b) => b.getAttribute('aria-current') !== 'true')!
    fireEvent.click(oldButton)
    expect(
      await screen.findByText('Chào bạn, mình là Minh Anh'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('realtime-chat-panel')).not.toBeInTheDocument()
    const url = String(replace.mock.calls.at(-1)?.[2])
    expect(url).toContain('specialist=spec-1')
    expect(url).toContain('appointmentId=a-old')
  })

  it('hides and shows the info column from the toggle', async () => {
    nav.search = 'specialist=spec-1'
    render(<MessagesWorkspace />)
    await screen.findByTestId('realtime-chat-panel')
    const toggle = screen.getByRole('button', { name: 'Ẩn thông tin' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(toggle)
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Thông tin buổi hẹn' }),
      ).not.toBeInTheDocument(),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Thông tin buổi hẹn' }))
    expect(
      await screen.findByRole('heading', { name: 'Thông tin buổi hẹn' }),
    ).toBeInTheDocument()
  })

  it('offers the messages before the newest page of a past session', async () => {
    const message = (messageId: string, content: string, sentAt: string) => ({
      messageId,
      senderId: 'spec-1',
      content,
      sentAt,
      state: 'VISIBLE',
    })
    api.history.mockImplementation(async (_id: string, cursor?: string) =>
      cursor
        ? {
            items: [message('m0', 'tin đầu buổi', '2026-10-01T15:00:30Z')],
            nextCursor: null,
            hasMore: false,
          }
        : {
            // The service answers newest first.
            items: [
              message('m2', 'tin cuối', '2026-10-01T15:02:00Z'),
              message('m1', 'tin giữa', '2026-10-01T15:01:00Z'),
            ],
            nextCursor: 'older',
            hasMore: true,
          },
    )
    nav.search = 'appointmentId=a-old'
    render(<MessagesWorkspace />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem tin nhắn cũ hơn' }),
    )

    await screen.findByText('tin đầu buổi')
    expect(api.history).toHaveBeenLastCalledWith('conv-1', 'older')
    expect(
      screen
        .getAllByText(/^tin (đầu buổi|giữa|cuối)$/)
        .map((n) => n.textContent),
    ).toEqual(['tin đầu buổi', 'tin giữa', 'tin cuối'])
    expect(
      screen.queryByRole('button', { name: 'Xem tin nhắn cũ hơn' }),
    ).not.toBeInTheDocument()
  })

  it('shows an error note when the history cannot load', async () => {
    api.eligibility.mockRejectedValue(new Error('down'))
    nav.search = 'appointmentId=a-old'
    render(<MessagesWorkspace />)
    expect(await screen.findByTestId('chat-error-state')).toHaveTextContent(
      'Chưa tải được lịch sử trò chuyện',
    )
  })

  it('reloads a past session history from Thử lại', async () => {
    api.eligibility.mockRejectedValueOnce(new Error('down'))
    nav.search = 'appointmentId=a-old'
    render(<MessagesWorkspace />)
    await screen.findByTestId('chat-error-state')
    const calls = api.eligibility.mock.calls.length
    fireEvent.click(
      screen.getByRole('button', { name: 'Thử tải lại lịch sử trò chuyện' }),
    )
    await waitFor(() =>
      expect(screen.queryByTestId('chat-error-state')).not.toBeInTheDocument(),
    )
    expect(api.eligibility.mock.calls.length).toBeGreaterThan(calls)
  })
})

describe('MessagesWorkspace (SPECIALIST)', () => {
  const linh = (id: string, start: string) =>
    appointment({ id, scheduledStartAt: start })
  beforeEach(() => {
    vi.clearAllMocks()
    nav.search = ''
    window.history.replaceState(null, '', '/specialist/messages')
    api.assigned.mockResolvedValue({
      items: [
        linh('c-1', '2026-10-01T15:00:00Z'),
        linh('c-2', '2026-11-01T15:00:00Z'),
        appointment({
          id: 'c-unknown',
          scheduledStartAt: '2026-09-01T15:00:00Z',
        }),
        unopenable,
      ],
      count: 4,
    })
    api.continuity.mockResolvedValue({
      items: [
        {
          appointmentId: 'c-1',
          userAccountId: 'client-linh',
          userDisplayName: 'Nguyễn Khánh Linh',
        },
        {
          appointmentId: 'c-2',
          userAccountId: 'client-linh',
          userDisplayName: 'Nguyễn Khánh Linh',
        },
      ],
    })
    api.summaries.mockResolvedValue({ items: [], count: 0 })
  })

  it('loads only appointment conversations assigned to the specialist', async () => {
    render(<MessagesWorkspace viewer="SPECIALIST" />)
    expect(
      await screen.findByRole('heading', {
        name: 'Tin nhắn với khách hàng',
        level: 1,
      }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', {
        name: 'Mở trò chuyện với Nguyễn Khánh Linh',
      }),
    ).toHaveAttribute('href', '/specialist/messages?client=client-linh')
    expect(api.assigned).toHaveBeenCalled()
    expect(api.list).not.toHaveBeenCalled()
    expect(screen.getByText('2 buổi')).toBeInTheDocument()
    expect(screen.queryByText('Chưa duyệt')).toBeNull()
  })

  it('shows client names to the specialist and keeps selection in the URL', async () => {
    nav.search = 'client=client-linh'
    const replace = vi.spyOn(window.history, 'replaceState')
    render(<MessagesWorkspace viewer="SPECIALIST" />)
    expect(
      await screen.findByRole('heading', { name: 'Nguyễn Khánh Linh' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Tất cả khách hàng/ }),
    ).toHaveAttribute('href', '/specialist/messages')
    expect(
      screen.getByRole('link', { name: /Hồ sơ khách hàng/ }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining('/specialist/clients?appointmentId='),
    )
    const rail = screen.getByRole('navigation', { name: 'Lịch sử các buổi' })
    const other = within(rail)
      .getAllByRole('button')
      .filter((b) => !b.hasAttribute('aria-pressed'))
      .find((b) => b.getAttribute('aria-current') !== 'true')!
    fireEvent.click(other)
    const url = String(replace.mock.calls.at(-1)?.[2])
    expect(url).toContain('client=client-linh')
    expect(url).toContain('appointmentId=')
  })
})
