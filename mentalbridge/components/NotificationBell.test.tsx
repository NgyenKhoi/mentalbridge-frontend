import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ACHIEVEMENT_RECHECK_EVENT } from '@/features/achievements/achievement-celebration'
import NotificationBell, {
  NOTIFICATIONS_UPDATED_EVENT,
} from './NotificationBell'
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/api/browser-notifications'

vi.mock('@/features/notifications/api/browser-notifications', () => ({
  getNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))

const push = vi.hoisted(() => ({
  emit: undefined as undefined | ((notificationId: string) => void),
  reconnected: undefined as undefined | (() => void),
  unsubscribe: vi.fn(),
}))
vi.mock('@/features/notifications/api/realtime-notifications', () => ({
  subscribeNotificationCreated: (
    listener: (id: string) => void,
    onReconnected?: () => void,
  ) => {
    push.emit = listener
    push.reconnected = onReconnected
    return push.unsubscribe
  },
}))

const toast = vi.hoisted(() => vi.fn())
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => ({ showNotificationToast: toast }),
}))

function item(id: string, title: string, read = false, kind = 'APPOINTMENT') {
  return {
    id,
    kind,
    title,
    body: `Nội dung ${title}`,
    priority: 'NORMAL',
    occurredAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    read,
    readAt: null,
    action: {
      type: 'APPOINTMENT',
      targetId: id as string | null,
      href: `/appointments/${id}`,
    },
    lifecycleState: 'ACTIVE',
    expiresAt: new Date().toISOString(),
  }
}

const page = (items: ReturnType<typeof item>[], unreadCount: number) => ({
  items,
  nextCursor: null,
  hasMore: false,
  unreadCount,
})

function renderBell() {
  return render(
    <NotificationBell viewAllHref="/specialist/notifications" className="btn">
      <svg />
    </NotificationBell>,
  )
}

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows a capped unread badge with an accessible name', async () => {
    vi.mocked(getNotifications).mockResolvedValue(
      page([item('a', 'Một')], 120) as never,
    )
    renderBell()
    expect(
      await screen.findByRole('button', { name: 'Thông báo, 120 chưa đọc' }),
    ).toHaveTextContent('99+')
  })

  it('opens a preview with the latest items and closes on Escape', async () => {
    vi.mocked(getNotifications).mockResolvedValue(
      page(
        [item('a', 'Yêu cầu lịch hẹn mới'), item('b', 'Cũ', true)],
        1,
      ) as never,
    )
    const user = userEvent.setup()
    renderBell()
    const bell = await screen.findByRole('button', {
      name: 'Thông báo, 1 chưa đọc',
    })
    await user.click(bell)
    expect(bell).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('link', { name: /Yêu cầu lịch hẹn mới/ }),
    ).toHaveAttribute('href', '/appointments/a')
    expect(screen.getByRole('link', { name: 'Xem tất cả' })).toHaveAttribute(
      'href',
      '/specialist/notifications',
    )
    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('region', { name: 'Thông báo gần đây' }),
    ).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('marks everything read and clears the badge', async () => {
    vi.mocked(getNotifications).mockResolvedValue(
      page([item('a', 'Một')], 1) as never,
    )
    vi.mocked(markAllNotificationsRead).mockResolvedValue({ updatedCount: 1 })
    const user = userEvent.setup()
    renderBell()
    await user.click(
      await screen.findByRole('button', { name: 'Thông báo, 1 chưa đọc' }),
    )
    await user.click(screen.getByRole('button', { name: 'Đọc tất cả' }))
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1)
    expect(
      await screen.findByRole('button', { name: 'Thông báo' }),
    ).toBeInTheDocument()
  })

  it('does not poll, and refetches on focus and when the tab becomes visible again', async () => {
    vi.useFakeTimers()
    vi.mocked(getNotifications)
      .mockResolvedValueOnce(page([item('a', 'Cũ', true)], 0) as never)
      .mockResolvedValue(
        page(
          [item('b', 'Yêu cầu lịch hẹn mới'), item('a', 'Cũ', true)],
          1,
        ) as never,
      )
    const onUpdate = vi.fn()
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdate)
    renderBell()
    await act(async () => {})
    expect(getNotifications).toHaveBeenCalledTimes(1)
    expect(toast).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(getNotifications).toHaveBeenCalledTimes(1)

    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(getNotifications).toHaveBeenCalledTimes(2)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Yêu cầu lịch hẹn mới' }),
    )
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }),
    ).toBeInTheDocument()

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    fireEvent(document, new Event('visibilitychange'))
    expect(getNotifications).toHaveBeenCalledTimes(2)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    await act(async () => {
      fireEvent(document, new Event('visibilitychange'))
    })
    expect(getNotifications).toHaveBeenCalledTimes(3)
    window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdate)
  })

  it('refetches once when the socket reconnects', async () => {
    vi.mocked(getNotifications).mockResolvedValue(page([], 0) as never)
    renderBell()
    await act(async () => {})
    expect(getNotifications).toHaveBeenCalledTimes(1)
    await act(async () => push.reconnected?.())
    expect(getNotifications).toHaveBeenCalledTimes(2)
  })

  it('refetches, toasts and broadcasts at once on a socket pointer, without a second toast from a later refetch', async () => {
    vi.useFakeTimers()
    vi.mocked(getNotifications)
      .mockResolvedValueOnce(page([item('a', 'Cũ', true)], 0) as never)
      .mockResolvedValue(
        page([item('b', 'Lịch hẹn mới'), item('a', 'Cũ', true)], 1) as never,
      )
    const onUpdate = vi.fn()
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdate)
    renderBell()
    await act(async () => {})
    expect(toast).not.toHaveBeenCalled()

    await act(async () => push.emit?.('b'))
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Lịch hẹn mới' }),
    )
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }),
    ).toBeInTheDocument()

    // A later refetch sees the same notification: no duplicate toast or event.
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(toast).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledTimes(1)
    window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onUpdate)
  })

  it('does not lose a socket pointer that arrives while a read is in flight', async () => {
    vi.useFakeTimers()
    let finishFirst: (value: never) => void = () => {}
    vi.mocked(getNotifications)
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishFirst = resolve)),
      )
      .mockResolvedValue(page([item('b', 'Lịch hẹn mới')], 1) as never)
    renderBell()
    await act(async () => {})
    await act(async () => push.emit?.('b'))
    await act(async () =>
      finishFirst(page([item('a', 'Cũ', true)], 0) as never),
    )
    expect(getNotifications).toHaveBeenCalledTimes(2)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Lịch hẹn mới' }),
    )
  })

  describe('achievement notice', () => {
    const earned = (id = 'ach-1', read = false) => ({
      ...item(id, 'Bạn vừa đạt một thành tựu mới', read, 'ACHIEVEMENT_EARNED'),
      body: id === 'ach-2' ? 'Hạt giống đầu tiên' : 'Trang viết đầu tiên',
      action: {
        type: 'OPEN_ACHIEVEMENTS',
        targetId: null,
        href: '/achievements',
      },
    })
    const arrive = async (...ids: string[]) => {
      vi.mocked(getNotifications)
        .mockResolvedValueOnce(page([item('a', 'Cũ', true)], 0) as never)
        .mockResolvedValue(
          page(
            [...ids.map((id) => earned(id)), item('a', 'Cũ', true)],
            ids.length,
          ) as never,
        )
      renderBell()
      await act(async () => {})
      await act(async () => push.emit?.(ids[0]))
    }

    beforeEach(() => localStorage.clear())

    it('opens a dialog for a new achievement instead of a toast, and "Xem thành tựu" marks it read', async () => {
      vi.mocked(markNotificationRead).mockResolvedValue({} as never)
      const user = userEvent.setup()
      await arrive('ach-1')
      const dialog = await screen.findByRole('dialog', {
        name: 'Bạn vừa đạt một thành tựu mới',
      })
      expect(dialog).toHaveTextContent('Trang viết đầu tiên')
      expect(toast).not.toHaveBeenCalled()
      expect(
        screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }),
      ).toBeInTheDocument()

      const view = screen.getByRole('link', { name: 'Xem thành tựu' })
      expect(view).toHaveAttribute('href', '/achievements')
      view.addEventListener('click', (event) => event.preventDefault())
      await user.click(view)
      await waitFor(() =>
        expect(markNotificationRead).toHaveBeenCalledWith('ach-1'),
      )
      expect(
        await screen.findByRole('button', { name: 'Thông báo' }),
      ).toBeInTheDocument()
      // The gallery will not celebrate this unlock a second time.
      expect(
        localStorage.getItem('mentalbridge_achievement_notice_shown'),
      ).toBe('1')
    })

    it('"Để sau" closes the dialog and keeps the notice unread', async () => {
      const user = userEvent.setup()
      await arrive('ach-1')
      await user.click(await screen.findByRole('button', { name: 'Để sau' }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      )
      expect(markNotificationRead).not.toHaveBeenCalled()
      expect(
        screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }),
      ).toBeInTheDocument()
    })

    it('shows queued achievements one after another and never repeats one', async () => {
      const user = userEvent.setup()
      await arrive('ach-1', 'ach-2')
      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'Trang viết đầu tiên',
      )
      await user.click(screen.getByRole('button', { name: 'Để sau' }))
      await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent(
          'Hạt giống đầu tiên',
        ),
      )
      await user.click(screen.getByRole('button', { name: 'Để sau' }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      )
      await act(async () => push.emit?.('ach-1'))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('stays silent for an achievement already unread on the first load', async () => {
      vi.mocked(getNotifications).mockResolvedValue(
        page([earned()], 1) as never,
      )
      renderBell()
      await act(async () => {})
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('leaves the celebration to the gallery when the user is already on /achievements', async () => {
      window.history.pushState({}, '', '/achievements')
      const recheck = vi.fn()
      window.addEventListener(ACHIEVEMENT_RECHECK_EVENT, recheck)
      await arrive('ach-1')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(recheck).toHaveBeenCalledTimes(1)
      window.removeEventListener(ACHIEVEMENT_RECHECK_EVENT, recheck)
      window.history.pushState({}, '', '/')
    })
  })

  it('unsubscribes from the socket on unmount', async () => {
    vi.mocked(getNotifications).mockResolvedValue(page([], 0) as never)
    const { unmount } = renderBell()
    await act(async () => {})
    unmount()
    expect(push.unsubscribe).toHaveBeenCalled()
  })
})
