import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/api-error'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  preview: vi.fn(),
}))
const inboxApi = vi.hoisted(() => ({
  get: vi.fn(),
  read: vi.fn(),
  readAll: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: inboxApi.push }),
}))
vi.mock(
  '@/features/notifications/api/browser-notification-preferences',
  () => ({
    getNotificationPreferences: api.get,
    getWellbeingDigestPreview: api.preview,
    saveNotificationPreferences: api.save,
  }),
)
vi.mock('@/features/notifications/api/browser-notifications', () => ({
  getNotifications: inboxApi.get,
  markNotificationRead: inboxApi.read,
  markAllNotificationsRead: inboxApi.readAll,
  deleteNotification: inboxApi.remove,
}))

import NotificationsPage from './page'

const preferences = {
  notificationsEnabled: true,
  channels: { inApp: true, email: false, push: false },
  contentGroups: {
    journalReminder: true,
    emotionCheckIn: true,
    streakMilestone: true,
    screeningReassessment: true,
    appointmentMessage: true,
    resourceSystem: true,
    communityInteraction: true,
    supportPlanReminder: true,
  },
  quietHours: {
    enabled: true,
    start: '22:00',
    end: '07:00',
    timeZone: 'Asia/Ho_Chi_Minh',
  },
  email: {
    cadence: 'IMMEDIATE' as const,
    wellbeingDigestEnabled: false,
    resourceRemindersEnabled: false,
    appointmentRemindersEnabled: false,
    dailyDigestTime: '19:00',
    resourceReminderTime: '18:30',
  },
  dailyReminderTime: '20:00',
  version: 0,
  updatedAt: '2026-09-26T00:00:00.000Z',
}

const notification = {
  id: 'c13e4567-e89b-42d3-a456-426614174000',
  kind: 'APPOINTMENT' as const,
  title: 'Lịch tư vấn sắp diễn ra',
  body: 'Bạn có một lịch tư vấn vào ngày mai.',
  priority: 'NORMAL' as const,
  occurredAt: '2026-09-26T01:00:00.000Z',
  createdAt: '2026-09-26T01:00:01.000Z',
  read: false,
  readAt: null,
  action: {
    type: 'OPEN_APPOINTMENTS' as const,
    targetId: null,
    href: '/appointments',
  },
  lifecycleState: 'ACTIVE' as const,
  expiresAt: '2026-12-25T01:00:01.000Z',
}

describe('Notification preferences page', () => {
  const browserTimers: Pick<Window, 'setTimeout' | 'clearTimeout'> = window
  const pendingTimeouts = new Set<ReturnType<Window['setTimeout']>>()

  beforeEach(() => {
    vi.clearAllMocks()
    const scheduleTimeout = browserTimers.setTimeout.bind(window)
    vi.spyOn(browserTimers, 'setTimeout').mockImplementation(
      (handler, delay, ...args) => {
        const timeout = scheduleTimeout(handler, delay, ...args)
        pendingTimeouts.add(timeout)
        return timeout
      },
    )
    api.get.mockResolvedValue({ preferences, etag: '"0"' })
    api.preview.mockResolvedValue({
      localDate: '2026-09-30',
      timeZone: 'Asia/Ho_Chi_Minh',
      scheduledTime: '19:00',
      eligibleNow: false,
      resourceItems: [],
      includeJournalPrompt: false,
      includeEmotionPrompt: false,
      empty: true,
    })
    inboxApi.get.mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
      unreadCount: 0,
    })
  })

  afterEach(() => {
    // Success toasts outlive these assertions; leave no callback for a torn-down DOM.
    for (const timeout of pendingTimeouts) window.clearTimeout(timeout)
    pendingTimeouts.clear()
    vi.restoreAllMocks()
  })

  it('renders the persisted inbox and marks one item read before following its action', async () => {
    const user = userEvent.setup()
    inboxApi.get.mockResolvedValueOnce({
      items: [notification],
      nextCursor: null,
      hasMore: false,
      unreadCount: 1,
    })
    inboxApi.read.mockResolvedValue({
      ...notification,
      read: true,
      readAt: '2026-09-26T02:00:00.000Z',
    })

    render(<NotificationsPage />)
    const title = await screen.findByText('Lịch tư vấn sắp diễn ra')
    const openButton = title.closest('button')
    expect(openButton).not.toBeNull()
    await user.click(openButton!)

    await waitFor(() =>
      expect(inboxApi.read).toHaveBeenCalledWith(notification.id),
    )
    expect(inboxApi.push).toHaveBeenCalledWith('/appointments')
    expect(screen.queryByLabelText('Chưa đọc')).not.toBeInTheDocument()
  })

  it('renders Journal and emotion reminders and milestones as distinct inbox kinds', async () => {
    inboxApi.get.mockResolvedValueOnce({
      items: [
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174001',
          kind: 'JOURNAL_REMINDER',
        },
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174002',
          kind: 'EMOTION_CHECKIN_REMINDER',
          action: null,
        },
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174003',
          kind: 'JOURNAL_STREAK_MILESTONE',
        },
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174004',
          kind: 'EMOTION_STREAK_MILESTONE',
          action: null,
        },
      ],
      nextCursor: null,
      hasMore: false,
      unreadCount: 4,
    })

    const { container } = render(<NotificationsPage />)

    expect(await screen.findByText('Nhật ký')).toBeVisible()
    expect(screen.getByText('Cảm xúc')).toBeVisible()
    expect(screen.getByText('Cột mốc nhật ký')).toBeVisible()
    expect(screen.getByText('Cột mốc cảm xúc')).toBeVisible()
    const renderedTimes = [...container.querySelectorAll('time')]
    expect(renderedTimes).toHaveLength(4)
    expect(
      renderedTimes.every(
        (time) => time.getAttribute('datetime') === notification.createdAt,
      ),
    ).toBe(true)
  })

  it('renders the assessment, SupportGuide, and account facts and follows the bound guide action', async () => {
    const user = userEvent.setup()
    const supportGuideId = 'f13e4567-e89b-42d3-a456-426614174000'
    const guideNotification = {
      ...notification,
      id: 'a13e4567-e89b-42d3-a456-426614174012',
      kind: 'SUPPORT_GUIDE_AVAILABLE' as const,
      title: 'Hướng dẫn hỗ trợ đã sẵn sàng',
      body: 'Hướng dẫn đã được lưu để bạn xem lại khi thuận tiện.',
      action: {
        type: 'OPEN_SUPPORT_GUIDE' as const,
        targetId: supportGuideId,
        href: `/support-guides/${supportGuideId}`,
      },
    }
    inboxApi.get.mockResolvedValueOnce({
      items: [
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174011',
          kind: 'ASSESSMENT_RESULT_AVAILABLE',
          title: 'Kết quả sàng lọc đã sẵn sàng',
          action: {
            type: 'OPEN_ASSESSMENTS',
            targetId: null,
            href: '/assessments',
          },
        },
        guideNotification,
        {
          ...notification,
          id: 'a13e4567-e89b-42d3-a456-426614174013',
          kind: 'ACCOUNT_STATUS',
          title: 'Tài khoản đã sẵn sàng',
          action: null,
        },
      ],
      nextCursor: null,
      hasMore: false,
      unreadCount: 3,
    })
    inboxApi.read.mockResolvedValue({
      ...guideNotification,
      read: true,
      readAt: '2026-09-26T02:00:00.000Z',
    })

    render(<NotificationsPage />)

    expect(await screen.findByText('Sàng lọc')).toBeVisible()
    expect(screen.getByText('Hướng dẫn hỗ trợ')).toBeVisible()
    expect(screen.getByText('Hệ thống')).toBeVisible()
    await user.click(
      screen.getByText(guideNotification.title).closest('button')!,
    )

    await waitFor(() =>
      expect(inboxApi.read).toHaveBeenCalledWith(guideNotification.id),
    )
    expect(inboxApi.push).toHaveBeenCalledWith(
      `/support-guides/${supportGuideId}`,
    )
  })

  it('renders a Community interaction and follows only the server-derived post deep link', async () => {
    const user = userEvent.setup()
    const postId = 'e13e4567-e89b-42d3-a456-426614174000'
    const communityNotification = {
      ...notification,
      kind: 'COMMUNITY_REPLY' as const,
      title: 'Bình luận của bạn có phản hồi mới',
      body: 'Một thành viên đã tiếp tục cuộc trò chuyện hỗ trợ.',
      action: {
        type: 'OPEN_COMMUNITY_POST' as const,
        targetId: postId,
        href: `/community/${postId}`,
      },
    }
    inboxApi.get.mockResolvedValueOnce({
      items: [communityNotification],
      nextCursor: null,
      hasMore: false,
      unreadCount: 1,
    })
    inboxApi.read.mockResolvedValue({
      ...communityNotification,
      read: true,
      readAt: '2026-09-26T02:00:00.000Z',
    })

    render(<NotificationsPage />)
    expect(await screen.findByText('Cộng đồng')).toBeVisible()
    const openButton = screen
      .getByText('Bình luận của bạn có phản hồi mới')
      .closest('button')
    expect(openButton).not.toBeNull()
    await user.click(openButton!)

    await waitFor(() => expect(inboxApi.read).toHaveBeenCalledTimes(1))
    expect(inboxApi.push).toHaveBeenCalledWith(`/community/${postId}`)
  })

  it('persists bulk read, deletion and cursor continuation', async () => {
    const user = userEvent.setup()
    const second = {
      ...notification,
      id: 'd13e4567-e89b-42d3-a456-426614174000',
      title: 'Tài nguyên mới',
      kind: 'SYSTEM_RESOURCE' as const,
      action: null,
    }
    inboxApi.get
      .mockResolvedValueOnce({
        items: [notification],
        nextCursor: 'next-page',
        hasMore: true,
        unreadCount: 2,
      })
      .mockResolvedValueOnce({
        items: [second],
        nextCursor: null,
        hasMore: false,
        unreadCount: 2,
      })
      .mockResolvedValueOnce({
        items: [
          { ...notification, read: true, readAt: '2026-09-26T02:00:00.000Z' },
          { ...second, read: true, readAt: '2026-09-26T02:00:00.000Z' },
        ],
        nextCursor: null,
        hasMore: false,
        unreadCount: 0,
      })
    inboxApi.readAll.mockResolvedValue({ updatedCount: 2 })
    inboxApi.remove.mockResolvedValue(undefined)

    const reload = vi.fn()
    window.addEventListener('mb:notifications-reload', reload)
    render(<NotificationsPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm thông báo' }),
    )
    expect(await screen.findByText('Tài nguyên mới')).toBeVisible()
    expect(inboxApi.get).toHaveBeenNthCalledWith(2, 'next-page')
    expect(reload).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /Đọc tất cả/i }))
    await waitFor(() => expect(inboxApi.readAll).toHaveBeenCalledTimes(1))
    expect(
      await screen.findByText('Bạn đã xem tất cả thông báo.'),
    ).toBeVisible()

    await user.click(
      screen.getByRole('button', { name: `Xóa thông báo: ${second.title}` }),
    )
    await waitFor(() => expect(inboxApi.remove).toHaveBeenCalledWith(second.id))
    // Once for mark-all, once for the delete.
    expect(reload).toHaveBeenCalledTimes(2)
    window.removeEventListener('mb:notifications-reload', reload)
    expect(screen.queryByText(second.title)).not.toBeInTheDocument()
    expect(screen.getByText('Đã xóa thông báo khỏi hộp thư.')).toBeVisible()
    await waitFor(
      () =>
        expect(
          screen.queryByText('Đã xóa thông báo khỏi hộp thư.'),
        ).not.toBeInTheDocument(),
      { timeout: 4000 },
    )
  })

  it('drops an older page that answers after Đọc tất cả reloaded the inbox', async () => {
    const user = userEvent.setup()
    const stale = {
      ...notification,
      id: 'e13e4567-e89b-42d3-a456-426614174000',
      title: 'Trang cũ về muộn',
    }
    let answerOlder: (page: unknown) => void = () => {}
    inboxApi.get
      .mockResolvedValueOnce({
        items: [notification],
        nextCursor: 'next-page',
        hasMore: true,
        unreadCount: 1,
      })
      .mockImplementationOnce(
        () => new Promise((resolve) => (answerOlder = resolve)),
      )
      .mockResolvedValueOnce({
        items: [{ ...notification, read: true }],
        nextCursor: null,
        hasMore: false,
        unreadCount: 0,
      })
    inboxApi.readAll.mockResolvedValue({ updatedCount: 1 })

    render(<NotificationsPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm thông báo' }),
    )
    await user.click(screen.getByRole('button', { name: /Đọc tất cả/i }))
    expect(
      await screen.findByText('Bạn đã xem tất cả thông báo.'),
    ).toBeVisible()
    answerOlder({
      items: [stale],
      nextCursor: 'later',
      hasMore: true,
      unreadCount: 1,
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByText('Trang cũ về muộn')).not.toBeInTheDocument()
  })

  it('shows recoverable inbox dependency failure and explicit empty state', async () => {
    const user = userEvent.setup()
    inboxApi.get.mockRejectedValueOnce(new Error('offline'))
    render(<NotificationsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Hộp thư thông báo tạm thời chưa tải được.',
    )
    inboxApi.get.mockResolvedValueOnce({
      items: [],
      nextCursor: null,
      hasMore: false,
      unreadCount: 0,
    })
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Chưa có thông báo')).toBeVisible()
  })

  it('loads persisted settings and saves all shared preference groups', async () => {
    const user = userEvent.setup()
    api.save.mockResolvedValue({
      preferences: {
        ...preferences,
        channels: { ...preferences.channels, email: true, push: true },
        version: 1,
      },
      etag: '"1"',
    })
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))

    expect(
      await screen.findByRole('switch', { name: 'Thông báo đẩy' }),
    ).toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('switch', { name: 'Email' }))
    await user.click(screen.getByRole('switch', { name: 'Thông báo đẩy' }))
    expect(screen.queryByLabelText('Múi giờ')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: { inApp: true, email: true, push: true },
        contentGroups: expect.objectContaining({
          resourceSystem: true,
          communityInteraction: true,
        }),
        quietHours: expect.objectContaining({ timeZone: 'Asia/Ho_Chi_Minh' }),
        email: expect.objectContaining({ cadence: 'IMMEDIATE' }),
      }),
      '"0"',
    )
    expect(await screen.findByText('Đã lưu cài đặt thông báo.')).toBeVisible()
  })

  it('lets the owner disable Community interaction notifications independently', async () => {
    const user = userEvent.setup()
    api.save.mockImplementation(async (patch) => ({
      preferences: { ...preferences, ...patch, version: 1 },
      etag: '"1"',
    }))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))

    const communityToggle = await screen.findByRole('switch', {
      name: 'Tương tác cộng đồng',
    })
    expect(communityToggle).toHaveAttribute('aria-checked', 'true')
    await user.click(communityToggle)
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        contentGroups: expect.objectContaining({
          communityInteraction: false,
        }),
      }),
      '"0"',
    )
  })

  it('saves the separate appointment reminder opt-in with quiet hours', async () => {
    const user = userEvent.setup()
    api.save.mockImplementation(async (patch) => ({
      preferences: { ...preferences, ...patch, version: 1 },
      etag: '"1"',
    }))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await user.click(await screen.findByRole('switch', { name: 'Email' }))
    await user.click(
      screen.getByRole('switch', { name: 'Nhắc lịch hẹn qua email' }),
    )
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        email: expect.objectContaining({
          appointmentRemindersEnabled: true,
          wellbeingDigestEnabled: false,
        }),
        quietHours: expect.objectContaining({
          enabled: true,
          timeZone: 'Asia/Ho_Chi_Minh',
        }),
      }),
      '"0"',
    )
    expect(await screen.findByText('Đã lưu cài đặt thông báo.')).toBeVisible()
    expect(
      screen.getByText(/Nếu giờ yên tĩnh kéo dài đến lúc bắt đầu/),
    ).toBeVisible()
  })

  it('explains why the appointment reminder is disabled while the email channel is off', async () => {
    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    const reminder = await screen.findByRole('switch', {
      name: 'Nhắc lịch hẹn qua email',
    })
    expect(reminder).toBeDisabled()
    expect(reminder).toHaveAccessibleDescription(
      'Bật kênh Email ở trên để nhận nhắc lịch qua email.',
    )
    expect(
      screen.getByText('Bật kênh Email ở trên để nhận nhắc lịch qua email.'),
    ).toBeVisible()

    await user.click(screen.getByRole('switch', { name: 'Email' }))
    expect(reminder).toBeEnabled()
    expect(
      screen.queryByText('Bật kênh Email ở trên để nhận nhắc lịch qua email.'),
    ).not.toBeInTheDocument()
  })

  it('hides appointment reminder toggle and omits field from patch when backend does not support it (MB-517 rollout)', async () => {
    const oldEmail = { ...preferences.email }
    delete (oldEmail as { appointmentRemindersEnabled?: boolean })
      .appointmentRemindersEnabled
    const oldPreferences = { ...preferences, email: oldEmail }
    api.get.mockResolvedValue({ preferences: oldPreferences, etag: '"0"' })

    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await screen.findByRole('switch', { name: 'Email' })

    // Toggle must be hidden because the backend capability is absent
    expect(
      screen.queryByRole('switch', { name: 'Nhắc lịch hẹn qua email' }),
    ).not.toBeInTheDocument()

    // Modify a different setting and save
    await user.click(screen.getByRole('switch', { name: 'Email' }))
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    const savedPatch = api.save.mock.calls[0][0]
    expect(savedPatch.email.appointmentRemindersEnabled).toBeUndefined()
  })

  it('keeps the appointment reminder change unsaved when persistence fails', async () => {
    const user = userEvent.setup()
    api.save.mockRejectedValue(new Error('provider unavailable'))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await user.click(await screen.findByRole('switch', { name: 'Email' }))
    await user.click(
      screen.getByRole('switch', { name: 'Nhắc lịch hẹn qua email' }),
    )
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    expect(await screen.findByRole('alert')).toBeVisible()
    expect(
      screen.queryByText('Đã lưu cài đặt thông báo.'),
    ).not.toBeInTheDocument()
    expect(api.save).toHaveBeenCalledTimes(1)
  })

  it('shows a recoverable load failure instead of local defaults', async () => {
    api.get.mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'tạm thời chưa tải được',
    )
    expect(
      screen.queryByRole('switch', { name: 'Email' }),
    ).not.toBeInTheDocument()
  })

  it('validates a quiet window before saving', async () => {
    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await screen.findByRole('switch', { name: 'Giờ yên tĩnh' })

    fireEvent.change(screen.getByLabelText('Bắt đầu'), {
      target: { value: '07:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('phải khác nhau')
    expect(api.save).not.toHaveBeenCalled()
  })

  it('saves an edited daily reminder time and confirms it under the field', async () => {
    const user = userEvent.setup()
    api.save.mockImplementation(async (patch) => ({
      preferences: { ...preferences, ...patch, version: 1 },
      etag: '"1"',
    }))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    const field = await screen.findByLabelText('Giờ nhắc mỗi ngày')
    expect(field).toHaveValue('20:00')
    expect(
      screen.getByText(
        'Nhắc viết nhật ký, ghi cảm xúc và kế hoạch hỗ trợ vào giờ này.',
      ),
    ).toBeVisible()
    expect(screen.queryByText(/Đã lưu giờ nhắc/)).not.toBeInTheDocument()

    fireEvent.change(field, { target: { value: '07:30' } })
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({ dailyReminderTime: '07:30' }),
      '"0"',
    )
    const status = await screen.findByText('Đã lưu giờ nhắc 07:30.')
    expect(status).toHaveAttribute('role', 'status')
    expect(status.closest('footer')).not.toBeNull()

    fireEvent.change(field, { target: { value: '08:00' } })
    await waitFor(() =>
      expect(screen.queryByText(/Đã lưu giờ nhắc/)).not.toBeInTheDocument(),
    )
  })

  it('does not announce a saved reminder time when only another preference changed', async () => {
    const user = userEvent.setup()
    api.save.mockImplementation(async (patch) => ({
      preferences: { ...preferences, ...patch, version: 1 },
      etag: '"1"',
    }))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await user.click(await screen.findByRole('switch', { name: 'Email' }))
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    expect(await screen.findByText('Đã lưu cài đặt thông báo.')).toBeVisible()
    expect(screen.queryByText(/Đã lưu giờ nhắc/)).not.toBeInTheDocument()
  })

  it('blocks saving an empty reminder time with an inline alert', async () => {
    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    const field = await screen.findByLabelText('Giờ nhắc mỗi ngày')

    fireEvent.change(field, { target: { value: '' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nhập giờ dạng HH:mm, ví dụ 20:00.',
    )
    expect(field).toBeInvalid()
    expect(field.getAttribute('aria-describedby')).toContain(
      screen.getByRole('alert').id,
    )
    expect(screen.getByRole('button', { name: 'Lưu cài đặt' })).toBeDisabled()
    expect(api.save).not.toHaveBeenCalled()

    fireEvent.change(field, { target: { value: '20:00' } })
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    )
  })

  it('saves the support plan reminder group independently', async () => {
    const user = userEvent.setup()
    api.save.mockImplementation(async (patch) => ({
      preferences: { ...preferences, ...patch, version: 1 },
      etag: '"1"',
    }))
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    const toggle = await screen.findByRole('switch', {
      name: 'Kế hoạch hỗ trợ hôm nay',
    })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(
      screen.getByText('Một lời nhắc khi kế hoạch có hoạt động trong ngày.'),
    ).toBeVisible()
    await user.click(toggle)
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1))
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({
        contentGroups: expect.objectContaining({ supportPlanReminder: false }),
      }),
      '"0"',
    )
  })

  it('shows the plan reminder in the inbox and opens the support plan', async () => {
    const user = userEvent.setup()
    const planReminder = {
      ...notification,
      kind: 'SUPPORT_PLAN_DAILY_REMINDER' as const,
      title: 'Bạn có hoạt động trong kế hoạch hôm nay',
      body: 'Mở MentalBridge để xem kế hoạch hỗ trợ hôm nay.',
      read: true,
      readAt: '2026-09-26T02:00:00.000Z',
      action: {
        type: 'OPEN_SUPPORT_PLAN' as const,
        targetId: null,
        href: '/support-plan',
      },
    }
    inboxApi.get.mockResolvedValueOnce({
      items: [planReminder],
      nextCursor: null,
      hasMore: false,
      unreadCount: 0,
    })
    render(<NotificationsPage />)

    expect(await screen.findByText('Kế hoạch hỗ trợ')).toBeVisible()
    await user.click(
      screen.getByRole('button', {
        name: /Bạn có hoạt động trong kế hoạch hôm nay[\s\S]*Mở MentalBridge/,
      }),
    )
    expect(inboxApi.push).toHaveBeenCalledWith('/support-plan')
  })

  it('shows the removal and achievement notices with their own labels and opens their pages', async () => {
    const user = userEvent.setup()
    const base = {
      ...notification,
      read: true,
      readAt: '2026-09-26T02:00:00.000Z',
    }
    inboxApi.get.mockResolvedValueOnce({
      items: [
        {
          ...base,
          id: '523e4567-e89b-42d3-a456-426614174000',
          kind: 'COMMUNITY_POST_REMOVED' as const,
          title: 'Bài viết của bạn đã bị gỡ',
          body: 'Bài viết đã được gỡ khỏi Cộng đồng.',
          action: {
            type: 'OPEN_COMMUNITY_GUIDELINES' as const,
            targetId: null,
            href: '/terms',
          },
        },
        {
          ...base,
          id: '623e4567-e89b-42d3-a456-426614174000',
          kind: 'ACHIEVEMENT_EARNED' as const,
          title: 'Bạn vừa đạt một thành tựu mới',
          body: 'Trang viết đầu tiên',
          action: {
            type: 'OPEN_ACHIEVEMENTS' as const,
            targetId: null,
            href: '/achievements',
          },
        },
      ],
      nextCursor: null,
      hasMore: false,
      unreadCount: 0,
    })
    render(<NotificationsPage />)

    expect(await screen.findByText('Thành tựu')).toBeVisible()
    await user.click(
      screen.getByRole('button', {
        name: /^Cộng đồng[\s\S]*Bài viết của bạn đã bị gỡ/,
      }),
    )
    expect(inboxApi.push).toHaveBeenCalledWith('/terms')
    await user.click(
      screen.getByRole('button', {
        name: /^Thành tựu[\s\S]*Trang viết đầu tiên/,
      }),
    )
    expect(inboxApi.push).toHaveBeenCalledWith('/achievements')
  })

  it('offers reload when another device has changed the version', async () => {
    api.save.mockRejectedValue(
      new ApiError({ message: 'stale', code: 'STALE', status: 412 }),
    )
    const user = userEvent.setup()
    render(<NotificationsPage />)
    await user.click(screen.getByRole('button', { name: /Cài đặt/i }))
    await user.click(await screen.findByRole('switch', { name: 'Email' }))
    await user.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('thiết bị khác')
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeVisible()
  })
})
